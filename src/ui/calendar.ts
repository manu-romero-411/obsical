/** Controller of the calendar rendered in place of an `obsical` code block. */

import { type App, Keymap, MarkdownRenderChild, Notice, type TFile } from 'obsidian';
import type { DailyNotes } from '../data/daily-notes';
import { t } from '../i18n';
import type { ObsicalSettings } from '../settings';
import type { ParsedBlock } from '../utils/block-options';
import {
	addDays,
	addMonths,
	type CalendarDate,
	monthWeeks,
	toIsoDate,
	todayDate,
	type Weekday,
	weekDays,
} from '../utils/dates';
import { ConfirmCreateModal } from './confirm-modal';
import type { CalendarContext, DayData, ViewMode } from './context';
import { renderDayGrid } from './day-grid';
import { renderHeader } from './header';
import { MarkerPopover } from './marker-popover';
import { renderDecade, renderYear } from './period-grid';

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

	markersOf(date: CalendarDate): string[] {
		return this.host.notes.markers(date, this.folder);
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
		const pane = Keymap.isModEvent(event);
		const open = async (): Promise<void> => {
			try {
				const file = await this.host.notes.ensure(date, this.folder);
				await this.host.app.workspace.getLeaf(pane).openFile(file);
			} catch (error) {
				this.reportError(error);
			}
		};
		if (this.host.notes.find(date, this.folder) || !this.settings.confirmCreate) {
			void open();
			return;
		}
		const path = this.host.notes.pathFor(date, this.folder);
		new ConfirmCreateModal(this.host.app, path, () => {
			void open();
		}).open();
	}

	openEvent(file: TFile, line: number, event: MouseEvent): void {
		const leaf = this.host.app.workspace.getLeaf(Keymap.isModEvent(event));
		leaf.openFile(file, { eState: { line } }).catch((error: unknown) => {
			this.reportError(error);
		});
	}

	openMarkers(anchor: HTMLElement, date: CalendarDate, title: string): void {
		this.closePopover();
		const folder = this.folder;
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
				close: () => {
					this.closePopover();
				},
			}),
		);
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
		const days = this.view === 'month' || this.view === 'week';
		const weeks = days ? await this.loadWeeks() : [];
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
		renderHeader(root, this);
		if (days) {
			renderDayGrid(root, weeks, this);
		} else if (this.view === 'year') {
			renderYear(root, this);
		} else {
			renderDecade(root, this);
		}
		if (focused) {
			root.querySelector<HTMLElement>(`[data-focus-key="${focused}"]`)?.focus();
		}
	}

	private async loadWeeks(): Promise<DayData[][]> {
		const { notes } = this.host;
		const folder = this.folder;
		const weeks =
			this.view === 'week'
				? [weekDays(this.anchor, this.firstDay)]
				: monthWeeks(this.anchor.year, this.anchor.month, this.firstDay);
		const showEvents = this.block.options.showEvents ?? this.settings.showEvents;
		const showHolidays = this.block.options.showHolidays ?? this.settings.showHolidays;

		const holidays = new Map<string, string>();
		if (showHolidays) {
			const years = new Set(weeks.flat().map((date) => date.year));
			for (const year of years) {
				for (const [date, name] of await notes.holidays(year, folder)) {
					holidays.set(date, name);
				}
			}
		}

		const load = async (date: CalendarDate): Promise<DayData> => {
			const file = notes.find(date, folder);
			return {
				date,
				file,
				markers: notes.markers(date, folder),
				events: file && showEvents ? await notes.events(file) : [],
				holiday: holidays.get(toIsoDate(date)) ?? null,
			};
		};
		return Promise.all(weeks.map((week) => Promise.all(week.map(load))));
	}
}
