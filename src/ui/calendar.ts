/** Controller of the calendar rendered in place of an `obsical` code block. */

import { type App, Keymap, MarkdownRenderChild, Menu, Notice, type TFile } from 'obsidian';
import type { DailyNotes, LoadedSheet } from '../data/daily-notes';
import { t } from '../i18n';
import type { ObsicalSettings } from '../settings';
import type { ParsedBlock } from '../utils/block-options';
import {
	addDays,
	addMonths,
	type CalendarDate,
	daysInMonth,
	makeDate,
	monthWeeks,
	toIsoDate,
	todayDate,
	type Weekday,
	weekDays,
} from '../utils/dates';
import { formatTime } from '../utils/events';
import { anniversariesOn, holidaysOn, type SheetEntry, yearsSince } from '../utils/holidays';
import { occursOn, type RecurringRule } from '../utils/recurrence';
import { markKey, vacationMarks } from '../utils/vacations';
import { loadAlerts } from './alerts';
import { ConfirmCreateModal } from './confirm-modal';
import type { CalendarContext, DayData, DayItem, ViewMode } from './context';
import { renderDayGrid } from './day-grid';
import { formatDate, withYears } from './dom';
import { renderHeader } from './header';
import { MarkerPopover } from './marker-popover';
import { renderDecade } from './period-grid';
import { renderYear } from './year-grid';

export interface CalendarHost {
	readonly app: App;
	readonly notes: DailyNotes;
	readonly settings: ObsicalSettings;
	readonly calendars: Set<ObsicalCalendar>;
}

export class ObsicalCalendar extends MarkdownRenderChild implements CalendarContext {
	view: ViewMode;
	anchor: CalendarDate;
	private popover: MarkerPopover | null = null;
	/** Identifies the latest render so that slower, older ones are discarded. */
	private generation = 0;

	constructor(
		containerEl: HTMLElement,
		private readonly host: CalendarHost,
		private readonly block: ParsedBlock,
	) {
		super(containerEl);
		this.view = block.options.view ?? host.settings.defaultView;
		this.anchor = block.options.date ?? todayDate();
	}

	override onload(): void {
		this.host.calendars.add(this);
		this.refresh();
	}

	override onunload(): void {
		this.generation++;
		this.host.calendars.delete(this);
	}

	refresh(): void {
		this.render().catch((error: unknown) => {
			this.reportError(error);
		});
	}

	get settings(): ObsicalSettings {
		return this.host.settings;
	}

	get firstDay(): Weekday {
		return this.block.options.firstDay ?? this.settings.firstDay;
	}

	get weekNumbers(): boolean {
		return this.block.options.weekNumbers ?? this.settings.weekNumbers;
	}

	get highlightWeekends(): boolean {
		return this.block.options.highlightWeekends ?? this.settings.highlightWeekends;
	}

	get adjacentDays(): boolean {
		return this.block.options.adjacentDays ?? this.settings.adjacentDays;
	}

	private get folder(): string {
		return this.block.options.folder ?? this.settings.folder;
	}

	show(view: ViewMode, anchor: CalendarDate = this.anchor): void {
		this.closePopover();
		this.view = view;
		this.anchor = anchor;
		this.refresh();
	}

	shift(direction: 1 | -1): void {
		const anchors: Record<ViewMode, () => CalendarDate> = {
			week: () => addDays(this.anchor, 7 * direction),
			month: () => addMonths(this.anchor, direction),
			year: () => addMonths(this.anchor, 12 * direction),
			decade: () => addMonths(this.anchor, 120 * direction),
		};
		this.show(this.view, anchors[this.view]());
	}

	openNote(date: CalendarDate, event: MouseEvent): void {
		const { notes } = this.host;
		const folder = this.folder;
		const path = notes.pathFor(date, folder);
		this.openOrCreate(path, () => notes.ensure(date, folder), t('createTitle'), event);
	}

	openSheet(year: number | null, event: MouseEvent): void {
		const { notes } = this.host;
		const path =
			year === null
				? notes.globalSheetPathFor(this.folder)
				: notes.sheetPathFor(year, this.folder);
		const create = (): Promise<TFile> => notes.ensureFile(path, this.sheetSkeleton(year));
		this.openOrCreate(path, create, t('createSheetTitle'), event);
	}

	/** Headings of a new sheet, using the first configured name of each part. */
	private sheetSkeleton(year: number | null): string {
		const heading = (names: string): string => names.split(',')[0]?.trim() ?? '';
		const title = year === null ? t('globalSheetTitle') : t('yearSheetTitle', { year });
		const { holidaySections, anniversarySections } = this.settings;
		return [
			`# ${title}`,
			`## ${heading(holidaySections)}`,
			`## ${heading(anniversarySections)}`,
			'',
		].join('\n\n');
	}

	/** Open a note, asking before creating it when so configured. */
	private openOrCreate(
		path: string,
		create: () => Promise<TFile>,
		title: string,
		event: MouseEvent,
	): void {
		const pane = Keymap.isModEvent(event);
		const open = async (): Promise<void> => {
			try {
				const file = await create();
				await this.host.app.workspace.getLeaf(pane).openFile(file);
			} catch (error) {
				this.reportError(error);
			}
		};
		if (this.host.app.vault.getFileByPath(path) || !this.settings.confirmCreate) {
			void open();
			return;
		}
		const confirm = (): void => {
			void open();
		};
		new ConfirmCreateModal(this.host.app, path, confirm, title).open();
	}

	openEvent(file: TFile, line: number, event: MouseEvent | KeyboardEvent): void {
		const leaf = this.host.app.workspace.getLeaf(Keymap.isModEvent(event));
		leaf.openFile(file, { eState: { line } }).catch((error: unknown) => {
			this.reportError(error);
		});
	}

	openRecurringMenu(anchor: HTMLElement, item: DayItem, date: CalendarDate): void {
		const { rule, file, line, title } = item;
		if (!rule) {
			return;
		}
		this.closePopover();
		const readable = formatDate(date, { day: 'numeric', month: 'short' });
		const menu = new Menu();
		menu.addItem((entry) =>
			entry
				.setTitle(t('skipDay'))
				.setIcon('calendar-x')
				.onClick(() => {
					this.setSkipped(rule, date, true).then(
						() => new Notice(t('skipped', { title, date: readable })),
						// Already reported by setSkipped.
						() => undefined,
					);
				}),
		);
		menu.addItem((entry) =>
			entry
				.setTitle(t('openRule'))
				.setIcon('pencil')
				.onClick((click) => {
					this.openEvent(file, line, click);
				}),
		);
		const box = anchor.getBoundingClientRect();
		menu.showAtPosition({ x: box.left, y: box.bottom }, anchor.doc);
	}

	openDayMenu(anchor: HTMLElement, day: DayData, title: string): void {
		this.closePopover();
		const folder = this.folder;
		const { date, occurrences } = day;
		this.popover = this.addChild(
			new MarkerPopover({
				anchor,
				title,
				definitions: this.settings.markers,
				selected: this.host.notes.markers(date, folder),
				toggle: async (value, enabled) => {
					try {
						return await this.host.notes.setMarker(
							date,
							value,
							enabled,
							this.settings.markers,
							folder,
						);
					} catch (error) {
						this.reportError(error);
						throw error;
					}
				},
				recurring: occurrences.map(({ rule, skipped }) => ({
					label: `${formatTime(rule.event.start)} ${rule.event.title}`,
					active: !skipped,
				})),
				toggleRecurring: async (index, active) => {
					const occurrence = occurrences[index];
					if (occurrence) {
						await this.setSkipped(occurrence.rule, date, !active);
					}
				},
				close: () => {
					this.closePopover();
				},
			}),
		);
	}

	private async setSkipped(
		rule: RecurringRule,
		date: CalendarDate,
		skipped: boolean,
	): Promise<void> {
		try {
			await this.host.notes.setSkipped(rule, date, skipped, this.folder);
		} catch (error) {
			this.reportError(error);
			throw error;
		}
	}

	private closePopover(): void {
		if (this.popover) {
			this.removeChild(this.popover);
			this.popover = null;
		}
	}

	private reportError(error: unknown): void {
		const message = error instanceof Error ? error.message : String(error);
		new Notice(t('writeError', { error: message }));
	}

	/** Read everything first and then replace the content at once, to avoid flicker. */
	private async render(): Promise<void> {
		const generation = ++this.generation;
		const loaded = await this.loadDays(this.visibleDates());
		const range = this.visibleRange();
		const alerts = range
			? await loadAlerts(this.host.notes, this.settings, this.folder, loaded.sheets, range)
			: { broken: [], invalidLines: [] };
		if (generation !== this.generation) {
			return;
		}

		const focused = this.containerEl.querySelector<HTMLElement>(':focus')?.dataset.focusKey;
		this.containerEl.empty();
		const root = this.containerEl.createDiv({ cls: `obsical obsical-view-${this.view}` });
		if (this.block.invalidLines.length > 0) {
			const lines = this.block.invalidLines.join(' · ');
			root.createDiv({ cls: 'obsical-warning', text: t('invalidLines', { lines }) });
		}
		if (loaded.invalidRules.length > 0) {
			const lines = loaded.invalidRules.join(' · ');
			root.createDiv({ cls: 'obsical-warning', text: t('invalidRules', { lines }) });
		}
		if (alerts.invalidLines.length > 0) {
			const lines = alerts.invalidLines.join(' · ');
			root.createDiv({ cls: 'obsical-warning', text: t('invalidAllowances', { lines }) });
		}
		renderHeader(root, this);
		for (const text of alerts.broken) {
			root.createDiv({ cls: 'obsical-alert', text, attr: { role: 'alert' } });
		}
		if (this.view === 'year') {
			renderYear(root, loaded.groups, this);
		} else if (this.view === 'decade') {
			renderDecade(root, this);
		} else {
			renderDayGrid(root, loaded.groups, this);
		}
		if (focused) {
			root.querySelector<HTMLElement>(`[data-focus-key="${focused}"]`)?.focus();
		}
	}

	/** Period the view is about, without the days borrowed from adjacent months. */
	private visibleRange(): { first: CalendarDate; last: CalendarDate } | null {
		const { year, month } = this.anchor;
		if (this.view === 'decade') {
			return null;
		}
		if (this.view === 'week') {
			const days = weekDays(this.anchor, this.firstDay);
			return { first: days[0] ?? this.anchor, last: days[days.length - 1] ?? this.anchor };
		}
		return this.view === 'month'
			? { first: makeDate(year, month, 1), last: makeDate(year, month + 1, 0) }
			: { first: makeDate(year, 1, 1), last: makeDate(year, 12, 31) };
	}

	/** Days to draw, grouped by week, or by month in the year view. */
	private visibleDates(): CalendarDate[][] {
		const { year, month } = this.anchor;
		const dates: Record<ViewMode, () => CalendarDate[][]> = {
			week: () => [weekDays(this.anchor, this.firstDay)],
			month: () => monthWeeks(year, month, this.firstDay),
			year: () =>
				Array.from({ length: 12 }, (_, index) =>
					Array.from({ length: daysInMonth(year, index + 1) }, (__, day) =>
						makeDate(year, index + 1, day + 1),
					),
				),
			decade: () => [],
		};
		return dates[this.view]();
	}

	private async loadDays(
		groups: CalendarDate[][],
	): Promise<{ groups: DayData[][]; invalidRules: string[]; sheets: LoadedSheet[] }> {
		if (groups.length === 0) {
			return { groups: [], invalidRules: [], sheets: [] };
		}
		const { notes } = this.host;
		const folder = this.folder;
		const showEvents = this.block.options.showEvents ?? this.settings.showEvents;
		const showHolidays = this.block.options.showHolidays ?? this.settings.showHolidays;

		// Read even when not shaded: working-day rules always skip holidays.
		const sheets = await notes.sheets(folder);
		const { rules, invalidLines } = showEvents
			? await notes.recurringRules(folder)
			: { rules: [], invalidLines: [] };
		const rulesFile = notes.recurringFile(folder);
		const daysOff = vacationMarks(this.settings.markers);
		const showAnniversaries =
			this.block.options.showAnniversaries ?? this.settings.showAnniversaries;
		const remembered = showAnniversaries
			? [...sheets, ...(await notes.noteAnniversaries(folder))]
			: [];
		const holidayName = (entries: SheetEntry[], date: CalendarDate): string =>
			entries
				.map((entry) => withYears(entry.description, yearsSince(entry, date)))
				.filter(Boolean)
				.join(' / ');

		const load = async (date: CalendarDate): Promise<DayData> => {
			const file = notes.find(date, folder);
			const iso = toIsoDate(date);
			const holidays = holidaysOn(sheets, date);
			const occurrences = rules
				.filter((rule) => occursOn(rule, date, holidays.length > 0))
				.sort((a, b) => a.event.start - b.event.start)
				.map((rule) => ({ rule, skipped: rule.except.has(iso) }));
			const written: DayItem[] =
				file && showEvents
					? (await notes.events(file)).map((event) => ({ ...event, file, rule: null }))
					: [];
			const repeated: DayItem[] = rulesFile
				? occurrences
						.filter((occurrence) => !occurrence.skipped)
						.map(({ rule }) => ({ ...rule.event, file: rulesFile, rule }))
				: [];
			const markers = notes.markers(date, folder);
			return {
				date,
				file,
				markers,
				vacation: markers.some((value) => daysOff.has(markKey(value))),
				events: [...written, ...repeated].sort((a, b) => a.start - b.start),
				occurrences,
				anniversaries: anniversariesOn(remembered, date).map(({ anniversary, scope }) => ({
					...anniversary,
					file: scope.file,
				})),
				holiday: showHolidays && holidays.length > 0 ? holidayName(holidays, date) : null,
			};
		};
		return {
			groups: await Promise.all(groups.map((group) => Promise.all(group.map(load)))),
			invalidRules: invalidLines,
			sheets,
		};
	}
}
