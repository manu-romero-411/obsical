/** Contracts between the calendar controller and its renderers. */

import type { TFile } from 'obsidian';
import type { ObsicalSettings } from '../settings';
import type { CalendarDate, Weekday } from '../utils/dates';
import type { CalendarEvent } from '../utils/events';
import type { Anniversary } from '../utils/holidays';
import type { RecurringRule } from '../utils/recurrence';

export type ViewMode = 'week' | 'month' | 'year' | 'decade';

/** An entry of a day: written in its note, or produced by a recurring rule. */
export interface DayItem extends CalendarEvent {
	file: TFile;
	rule: RecurringRule | null;
}

/** A rule whose pattern falls on a given day. */
export interface Occurrence {
	rule: RecurringRule;
	skipped: boolean;
}

/** Everything needed to draw one day cell. */
export interface DayData {
	date: CalendarDate;
	file: TFile | null;
	markers: string[];
	events: DayItem[];
	/** Includes the skipped occurrences, so that they can be restored. */
	occurrences: Occurrence[];
	anniversaries: (Anniversary & { file: TFile })[];
	/** Holiday name, possibly empty, or null for a regular day. */
	holiday: string | null;
	/** Whether it has a marker for days off. */
	vacation: boolean;
}

export interface CalendarContext {
	readonly view: ViewMode;
	readonly anchor: CalendarDate;
	readonly settings: ObsicalSettings;
	readonly firstDay: Weekday;
	readonly weekNumbers: boolean;
	readonly highlightWeekends: boolean;
	readonly adjacentDays: boolean;
	show(view: ViewMode, anchor?: CalendarDate): void;
	shift(direction: 1 | -1): void;
	/** Open the sheet of holidays of a year, or the global one for null. */
	openSheet(year: number | null, event: MouseEvent): void;
	openNote(date: CalendarDate, event: MouseEvent): void;
	openEvent(file: TFile, line: number, event: MouseEvent | KeyboardEvent): void;
	openRecurringMenu(anchor: HTMLElement, item: DayItem, date: CalendarDate): void;
	openDayMenu(anchor: HTMLElement, day: DayData, title: string): void;
}
