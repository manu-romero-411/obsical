/** Contracts between the calendar controller and its renderers. */

import type { TFile } from 'obsidian';
import type { ObsicalSettings } from '../settings';
import type { CalendarDate, Weekday } from '../utils/dates';
import type { CalendarEvent } from '../utils/events';

export type ViewMode = 'week' | 'month' | 'year' | 'decade';

/** Everything needed to draw one day cell. */
export interface DayData {
	date: CalendarDate;
	file: TFile | null;
	markers: string[];
	events: CalendarEvent[];
	/** Holiday name, possibly empty, or null for a regular day. */
	holiday: string | null;
}

export interface CalendarContext {
	readonly view: ViewMode;
	readonly anchor: CalendarDate;
	readonly settings: ObsicalSettings;
	readonly firstDay: Weekday;
	readonly weekNumbers: boolean;
	readonly highlightWeekends: boolean;
	readonly adjacentDays: boolean;
	markersOf(date: CalendarDate): string[];
	show(view: ViewMode, anchor?: CalendarDate): void;
	shift(direction: 1 | -1): void;
	openNote(date: CalendarDate, event: MouseEvent): void;
	openEvent(file: TFile, line: number, event: MouseEvent): void;
	openMarkers(anchor: HTMLElement, date: CalendarDate, title: string): void;
}
