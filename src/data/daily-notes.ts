/** Access to the daily notes of the vault. */

import { type App, moment, normalizePath, TFile } from 'obsidian';
import { DEFAULT_HOLIDAYS_PATH, type ObsicalSettings } from '../settings';
import { t } from '../i18n';
import { type CalendarDate, toIsoDate } from '../utils/dates';
import { type CalendarEvent, parseEvents, parseSectionNames } from '../utils/events';
import { type Anniversary, parseAnniversaries, parseHolidays } from '../utils/holidays';
import {
	type MarkerDefinition,
	parseMarkerData,
	PROPERTY_NAME,
	toggleMarker,
} from '../utils/markers';
import {
	type ParsedRules,
	parseRules,
	type RecurringRule,
	setException,
} from '../utils/recurrence';

function orDefault(format: string | undefined, fallback: string): string {
	const trimmed = format?.trim() ?? '';
	return trimmed === '' ? fallback : trimmed;
}

export class DailyNotes {
	/** Writes are serialized so that quick clicks never create the same note twice. */
	private queue: Promise<unknown> = Promise.resolve();

	constructor(
		private readonly app: App,
		private readonly settings: () => ObsicalSettings,
	) {}

	pathFor(date: CalendarDate, folder = this.settings().folder): string {
		const name = moment(toIsoDate(date), 'YYYY-MM-DD').format(this.settings().pathFormat);
		return normalizePath(`${folder}/${name}.md`);
	}

	find(date: CalendarDate, folder?: string): TFile | null {
		return this.app.vault.getFileByPath(this.pathFor(date, folder));
	}

	markers(date: CalendarDate, folder?: string): string[] {
		const file = this.find(date, folder);
		if (!file) {
			return [];
		}
		const frontmatter = this.app.metadataCache.getFileCache(file)?.frontmatter;
		return parseMarkerData(frontmatter?.[PROPERTY_NAME]);
	}

	/** Timed items of a note. The file is only read if it has a matching heading. */
	async events(file: TFile): Promise<CalendarEvent[]> {
		const sections = parseSectionNames(this.settings().eventSections);
		const headings = this.app.metadataCache.getFileCache(file)?.headings ?? [];
		const relevant = headings.some(
			(item) => item.level === 2 && sections.has(item.heading.trim().toLocaleLowerCase()),
		);
		return relevant ? parseEvents(await this.app.vault.cachedRead(file), sections) : [];
	}

	holidaysPathFor(year: number, folder = this.settings().folder): string {
		const configured = this.settings().holidaysPath.trim() || DEFAULT_HOLIDAYS_PATH;
		const name = configured.replace(/\.md$/i, '').replaceAll('{year}', String(year));
		return normalizePath(`${folder}/${name}.md`);
	}

	/** Map from ISO date to holiday name; empty when the year has no file. */
	async holidays(year: number, folder?: string): Promise<Map<string, string>> {
		const file = this.app.vault.getFileByPath(this.holidaysPathFor(year, folder));
		if (!file) {
			return new Map();
		}
		const content = await this.app.vault.cachedRead(file);
		return parseHolidays(content, year, this.anniversarySections());
	}

	/**
	 * Anniversaries of every yearly sheet, so that writing one once is enough.
	 * An entry copied to several sheets is taken from the most recent one.
	 */
	async anniversaries(folder?: string): Promise<(Anniversary & { file: TFile })[]> {
		const sections = this.anniversarySections();
		const found = new Map<string, Anniversary & { file: TFile }>();
		for (const file of this.holidayFiles(folder)) {
			const content = await this.app.vault.cachedRead(file);
			for (const item of parseAnniversaries(content, sections)) {
				const key = `${item.month}-${item.day} ${item.description.toLocaleLowerCase()}`;
				found.set(key, { ...item, file });
			}
		}
		return [...found.values()];
	}

	private anniversarySections(): Set<string> {
		return parseSectionNames(this.settings().anniversarySections);
	}

	/** Files matching the holidays path for any year, oldest first. */
	private holidayFiles(folder = this.settings().folder): TFile[] {
		const placeholder = 9999;
		const escaped = this.holidaysPathFor(placeholder, folder).replace(
			/[.*+?^${}()|[\]\\]/g,
			'\\$&',
		);
		const [first = '', ...rest] = escaped.split(String(placeholder));
		// Every occurrence of the year in the path must be the same one.
		const source = rest.reduce(
			(pattern, part, index) => `${pattern}${index === 0 ? '(\\d{4})' : '\\1'}${part}`,
			first,
		);
		const matcher = new RegExp(`^${source}$`);
		return this.app.vault
			.getMarkdownFiles()
			.filter((file) => matcher.test(file.path))
			.sort((a, b) => a.path.localeCompare(b.path));
	}

	recurringPathFor(folder = this.settings().folder): string {
		const configured = this.settings().recurringPath.trim() || t('defaultRecurringPath');
		return normalizePath(`${folder}/${configured.replace(/\.md$/i, '')}.md`);
	}

	recurringFile(folder?: string): TFile | null {
		return this.app.vault.getFileByPath(this.recurringPathFor(folder));
	}

	async recurringRules(folder?: string): Promise<ParsedRules> {
		const file = this.recurringFile(folder);
		return file
			? parseRules(await this.app.vault.cachedRead(file))
			: { rules: [], invalidLines: [] };
	}

	/** Skip or restore one occurrence by editing the except field of its rule. */
	async setSkipped(
		rule: RecurringRule,
		date: CalendarDate,
		skipped: boolean,
		folder?: string,
	): Promise<void> {
		const file = this.recurringFile(folder);
		let found = false;
		if (file) {
			await this.app.vault.process(file, (content) => {
				const updated = setException(content, rule, date, skipped);
				found = updated !== null;
				return updated ?? content;
			});
		}
		if (!found) {
			throw new Error(t('ruleMissing'));
		}
	}

	ensure(date: CalendarDate, folder?: string): Promise<TFile> {
		return this.enqueue(() => this.getOrCreate(date, folder));
	}

	/** Toggle a marker and return the values now stored in the note. */
	setMarker(
		date: CalendarDate,
		value: string,
		enabled: boolean,
		definitions: readonly MarkerDefinition[],
		folder?: string,
	): Promise<string[]> {
		return this.enqueue(async () => {
			const existing = this.find(date, folder);
			if (!existing && !enabled) {
				return [];
			}
			const file = existing ?? (await this.getOrCreate(date, folder));
			let result: string[] = [];
			await this.app.fileManager.processFrontMatter(
				file,
				(frontmatter: Record<string, unknown>) => {
					const current = parseMarkerData(frontmatter[PROPERTY_NAME]);
					result = toggleMarker(current, value, enabled, definitions);
					if (result.length > 0) {
						frontmatter[PROPERTY_NAME] = result;
					} else {
						Reflect.deleteProperty(frontmatter, PROPERTY_NAME);
					}
				},
			);
			return result;
		});
	}

	private enqueue<T>(task: () => Promise<T>): Promise<T> {
		const result = this.queue.then(task);
		this.queue = result.catch(() => undefined);
		return result;
	}

	private async getOrCreate(date: CalendarDate, folder?: string): Promise<TFile> {
		const path = this.pathFor(date, folder);
		const existing = this.app.vault.getFileByPath(path);
		if (existing) {
			return existing;
		}
		await this.createFolders(path);
		return this.app.vault.create(path, await this.initialContent(date, path));
	}

	private async createFolders(filePath: string): Promise<void> {
		const parts = filePath.split('/').slice(0, -1);
		for (let depth = 1; depth <= parts.length; depth++) {
			const folder = parts.slice(0, depth).join('/');
			if (!this.app.vault.getFolderByPath(folder)) {
				await this.app.vault.createFolder(folder);
			}
		}
	}

	private async initialContent(date: CalendarDate, path: string): Promise<string> {
		const templatePath = this.settings().templatePath.trim();
		if (templatePath === '') {
			return '';
		}
		const withExtension = templatePath.endsWith('.md') ? templatePath : `${templatePath}.md`;
		const template = this.app.vault.getFileByPath(normalizePath(withExtension));
		if (!template) {
			return '';
		}
		const day = moment(toIsoDate(date), 'YYYY-MM-DD');
		const title = path.slice(path.lastIndexOf('/') + 1, -'.md'.length);
		const content = await this.app.vault.cachedRead(template);
		return content
			.replace(/\{\{\s*date\s*(?::([^}]*))?\}\}/gi, (_, format?: string) =>
				day.format(orDefault(format, 'YYYY-MM-DD')),
			)
			.replace(/\{\{\s*time\s*(?::([^}]*))?\}\}/gi, (_, format?: string) =>
				moment().format(orDefault(format, 'HH:mm')),
			)
			.replace(/\{\{\s*title\s*\}\}/gi, () => title);
	}
}
