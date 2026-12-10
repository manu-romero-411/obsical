/**
 * Parser for the sheets of holidays and anniversaries:
 *
 *     # Holidays 2026
 *     ## Holidays
 *     - 01-01: New Year's Day
 *     ## Anniversaries
 *     - 1998-03-14 🎂 Ann's birthday
 *
 * A yearly sheet applies to its own year only; the global sheet applies to every
 * year. This module has no Obsidian imports.
 */

import { type CalendarDate, daysInMonth, parseIsoDate } from './dates';
import { listLines, plainText } from './events';
import { splitMark } from './markers';

export interface SheetEntry {
	month: number;
	day: number;
	/** Year in which it happened, when written. */
	year: number | null;
	description: string;
	/** Zero-based line in the sheet. */
	line: number;
}

export interface Anniversary extends SheetEntry {
	/** Emoji or `icon:<id>`. */
	mark: string;
}

export interface Sheet {
	holidays: SheetEntry[];
	anniversaries: Anniversary[];
}

/** Lower-cased names of the level 2 headings of each part. */
export interface SheetSections {
	holidays: ReadonlySet<string>;
	anniversaries: ReadonlySet<string>;
}

/** A sheet together with the year it belongs to, null for the global one. */
export interface SheetScope {
	sheet: Sheet;
	year: number | null;
}

const DEFAULT_MARK = '📅';
const LEAP_YEAR = 2000;
const ENTRY = /^(?:(\d{4})-)?(\d{1,2})-(\d{1,2})(?!\d)\s*(?:[:\-–—]\s*)?(.*)$/;

function parseEntry(text: string, line: number): SheetEntry | null {
	const match = ENTRY.exec(text);
	if (!match) {
		return null;
	}
	const year = match[1] === undefined ? null : Number(match[1]);
	// Without a year, 29 February must still be accepted.
	const date = parseIsoDate(`${year ?? LEAP_YEAR}-${match[2] ?? ''}-${match[3] ?? ''}`);
	return date
		? { month: date.month, day: date.day, year, description: match[4]?.trim() ?? '', line }
		: null;
}

/**
 * Dated list items of both parts. Items before any level 2 heading are holidays,
 * and those under other headings are ignored.
 */
export function parseSheet(content: string, sections: SheetSections): Sheet {
	const sheet: Sheet = { holidays: [], anniversaries: [] };
	for (const { text, section, line } of listLines(content)) {
		const entry = parseEntry(text, line);
		if (!entry) {
			continue;
		}
		if (section === null || sections.holidays.has(section)) {
			sheet.holidays.push({ ...entry, description: plainText(entry.description) });
		} else if (sections.anniversaries.has(section)) {
			const { mark, rest } = splitMark(entry.description);
			sheet.anniversaries.push({
				...entry,
				mark: mark || DEFAULT_MARK,
				description: plainText(rest),
			});
		}
	}
	return sheet;
}

/** Years elapsed on that date, or null when unknown or zero. */
export function yearsSince(entry: SheetEntry, date: CalendarDate): number | null {
	return entry.year !== null && date.year > entry.year ? date.year - entry.year : null;
}

/** Nothing is shown outside the sheet's year or before the year it happened. */
function inRange(entry: SheetEntry, scope: SheetScope, date: CalendarDate): boolean {
	if (scope.year !== null && date.year !== scope.year) {
		return false;
	}
	return entry.year === null || date.year >= entry.year;
}

/**
 * Holidays on a date. In a yearly sheet, an entry dated in another year is a
 * leftover of a copied sheet and is ignored.
 */
export function holidaysOn(scopes: readonly SheetScope[], date: CalendarDate): SheetEntry[] {
	const found = new Map<string, SheetEntry>();
	for (const scope of scopes) {
		for (const entry of scope.sheet.holidays) {
			const stale = scope.year !== null && entry.year !== null && entry.year !== scope.year;
			const matches = entry.month === date.month && entry.day === date.day;
			if (!stale && matches && inRange(entry, scope, date)) {
				found.set(entry.description.toLocaleLowerCase(), entry);
			}
		}
	}
	return [...found.values()];
}

/** Anniversaries on a date; 29 February moves to the 28th in common years. */
export function anniversariesOn<T extends SheetScope>(
	scopes: readonly T[],
	date: CalendarDate,
): { anniversary: Anniversary; scope: T }[] {
	const found = new Map<string, { anniversary: Anniversary; scope: T }>();
	for (const scope of scopes) {
		for (const anniversary of scope.sheet.anniversaries) {
			const day = Math.min(anniversary.day, daysInMonth(date.year, anniversary.month));
			const matches = anniversary.month === date.month && day === date.day;
			if (matches && inRange(anniversary, scope, date)) {
				const key = anniversary.description.toLocaleLowerCase();
				found.set(key, { anniversary, scope });
			}
		}
	}
	return [...found.values()];
}
