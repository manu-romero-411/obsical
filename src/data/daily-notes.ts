/** Access to the daily notes of the vault. */

import { type App, moment, normalizePath, TFile } from 'obsidian';
import { DEFAULT_HOLIDAYS_PATH, DEFAULT_RULES_PATH, type ObsicalSettings } from '../settings';
import { t } from '../i18n';
import { type MarkedDay, parseAllowances, type ParsedAllowances } from '../utils/allowance';
import { type CalendarDate, parseIsoDate, toIsoDate } from '../utils/dates';
import { type CalendarEvent, parseEvents, parseSectionNames } from '../utils/events';
import { parseNoteAnniversaries, parseSheet, type SheetScope } from '../utils/holidays';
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

export interface LoadedSheet extends SheetScope {
	file: TFile;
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
		return this.hasSection(file, sections)
			? parseEvents(await this.app.vault.cachedRead(file), sections)
			: [];
	}

	/** Anniversaries written in any daily note, as one sheet per note. */
	async noteAnniversaries(folder = this.settings().folder): Promise<LoadedSheet[]> {
		const sections = parseSectionNames(this.settings().anniversarySections);
		const loaded: LoadedSheet[] = [];
		for (const file of this.app.vault.getMarkdownFiles()) {
			if (!this.hasSection(file, sections)) {
				continue;
			}
			const date = this.dateOf(file, folder);
			if (!date) {
				continue;
			}
			const content = await this.app.vault.cachedRead(file);
			const anniversaries = parseNoteAnniversaries(content, sections, date);
			loaded.push({ year: date.year, file, sheet: { holidays: [], anniversaries } });
		}
		return loaded;
	}

	globalSheetPathFor(folder = this.settings().folder): string {
		const configured = this.settings().globalSheetPath.trim() || t('defaultGlobalSheetPath');
		return normalizePath(`${folder}/${configured.replace(/\.md$/i, '')}.md`);
	}

	/** The global sheet and every yearly one, skipping missing files. */
	async sheets(folder?: string): Promise<LoadedSheet[]> {
		const { holidaySections, anniversarySections } = this.settings();
		const sections = {
			holidays: parseSectionNames(holidaySections),
			anniversaries: parseSectionNames(anniversarySections),
		};
		const global = this.app.vault.getFileByPath(this.globalSheetPathFor(folder));
		const wanted = [
			...(global ? [{ year: null, file: global }] : []),
			...this.filesByYear(this.yearlyTemplate(), folder),
		];
		const loaded: LoadedSheet[] = [];
		for (const { year, file } of wanted) {
			const sheet = parseSheet(await this.app.vault.cachedRead(file), sections);
			loaded.push({ year, file, sheet });
		}
		return loaded;
	}

	/** Path of the yearly sheet of holidays and anniversaries. */
	sheetPathFor(year: number, folder = this.settings().folder): string {
		const configured = this.yearlyTemplate().replaceAll('{year}', String(year));
		return normalizePath(`${folder}/${configured.replace(/\.md$/i, '')}.md`);
	}

	/** Open an existing file, or create it with that content. */
	ensureFile(path: string, content: string): Promise<TFile> {
		return this.enqueue(async () => {
			const existing = this.app.vault.getFileByPath(path);
			if (existing) {
				return existing;
			}
			await this.createFolders(path);
			return this.app.vault.create(path, content);
		});
	}

	/** Rules for days off found in the notes of the years. */
	async allowances(folder?: string): Promise<(ParsedAllowances & { year: number })[]> {
		const sections = parseSectionNames(this.settings().rulesSections);
		const template = this.settings().rulesPath.trim() || DEFAULT_RULES_PATH;
		const found: (ParsedAllowances & { year: number })[] = [];
		for (const { year, file } of this.filesByYear(template, folder)) {
			if (year !== null && this.hasSection(file, sections)) {
				const content = await this.app.vault.cachedRead(file);
				found.push({ year, ...parseAllowances(content, sections, year) });
			}
		}
		return found;
	}

	/** Every daily note that has markers. */
	markedDays(folder = this.settings().folder): MarkedDay[] {
		return this.app.vault.getMarkdownFiles().flatMap((file) => {
			const frontmatter = this.app.metadataCache.getFileCache(file)?.frontmatter;
			const values = parseMarkerData(frontmatter?.[PROPERTY_NAME]);
			const date = values.length > 0 ? this.dateOf(file, folder) : null;
			return date ? [{ date, values }] : [];
		});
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

	private yearlyTemplate(): string {
		return this.settings().holidaysPath.trim() || DEFAULT_HOLIDAYS_PATH;
	}

	/** Files matching a path template. Without {year} it applies to every year. */
	private filesByYear(
		configured: string,
		folder = this.settings().folder,
	): { year: number | null; file: TFile }[] {
		const path = normalizePath(`${folder}/${configured.replace(/\.md$/i, '')}.md`);
		const source = path
			.split('{year}')
			.map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
			.reduce((pattern, part, index) => {
				const year = index === 1 ? '(\\d{4})' : '\\1';
				return `${pattern}${year}${part}`;
			});
		const matcher = new RegExp(`^${source}$`);
		return this.app.vault
			.getMarkdownFiles()
			.flatMap((file) => {
				const match = matcher.exec(file.path);
				const year = match?.[1] === undefined ? null : Number(match[1]);
				return match ? [{ year, file }] : [];
			})
			.sort((first, second) => (first.year ?? 0) - (second.year ?? 0));
	}

	/** Date of a daily note according to its path, or null for any other file. */
	private dateOf(file: TFile, folder: string): CalendarDate | null {
		const root = normalizePath(`${folder}/`);
		const prefix = root === '' || root === '/' ? '' : `${root}/`;
		if (!file.path.startsWith(prefix)) {
			return null;
		}
		const name = file.path.slice(prefix.length, -'.md'.length);
		const parsed = moment(name, this.settings().pathFormat, true);
		if (!parsed.isValid()) {
			return null;
		}
		const date = parseIsoDate(parsed.format('YYYY-MM-DD'));
		return date && this.pathFor(date, folder) === file.path ? date : null;
	}

	private hasSection(file: TFile, sections: ReadonlySet<string>): boolean {
		const headings = this.app.metadataCache.getFileCache(file)?.headings ?? [];
		return headings.some(
			(item) => item.level === 2 && sections.has(item.heading.trim().toLocaleLowerCase()),
		);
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
