/**
 * Parser for the sheets of holidays and anniversaries:
 *
 *     # Holidays 2026
 *     ## Holidays
 *     - 01-01: New Year's Day
 *     ## Anniversaries
 *     - 1998-03-14 🎂 Ann's birthday
 *
 * The global sheet applies to every year. In a yearly sheet, holidays apply to
 * its own year only, while anniversaries repeat from that year onwards. Daily
 * notes may hold anniversaries too, which repeat from the date of the note.
 *
 * This module has no Obsidian imports.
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

/**
 * A sheet together with the year it belongs to: that of a yearly sheet or daily
 * note, or null for the global sheet.
 */
export interface SheetScope {
	sheet: Sheet;
	year: number | null;
}

const DEFAULT_MARK = '📅';
const LEAP_YEAR = 2000;
const YEAR_FIELD = /\[(?:year|año|ano)::\s*(\d{4})\s*\]|\((?:year|año|ano)::\s*(\d{4})\s*\)/i;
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

/**
 * Anniversaries of a daily note: the top-level items of the configured sections.
 * The note gives the day, and `[year:: 1998]` an earlier year of origin.
 */
export function parseNoteAnniversaries(
	content: string,
	sections: ReadonlySet<string>,
	date: CalendarDate,
): Anniversary[] {
	return listLines(content).flatMap(({ text, section, line, source }) => {
		// Indented items are details of the one above.
		if (section === null || !sections.has(section) || /^\s/.test(source)) {
			return [];
		}
		const field = YEAR_FIELD.exec(text);
		const year = field ? Number(field[1] ?? field[2]) : null;
		const { mark, rest } = splitMark(text.replace(YEAR_FIELD, '').trim());
		const description = plainText(rest);
		if (mark === '' && description === '') {
			return [];
		}
		const { month, day } = date;
		return [{ month, day, year, description, line, mark: mark || DEFAULT_MARK }];
	});
}

/** Years elapsed on that date, or null when unknown or zero. */
export function yearsSince(entry: SheetEntry, date: CalendarDate): number | null {
	return entry.year !== null && date.year > entry.year ? date.year - entry.year : null;
}

/**
 * Holidays on a date. In a yearly sheet, an entry dated in another year is a
 * leftover of a copied sheet and is ignored.
 */
export function holidaysOn(scopes: readonly SheetScope[], date: CalendarDate): SheetEntry[] {
	const found = new Map<string, SheetEntry>();
	for (const { sheet, year } of scopes) {
		if (year !== null && date.year !== year) {
			continue;
		}
		for (const entry of sheet.holidays) {
			const matches = entry.month === date.month && entry.day === date.day;
			const stale = year !== null && entry.year !== null && entry.year !== year;
			const started = entry.year === null || date.year >= entry.year;
			if (matches && !stale && started) {
				found.set(entry.description.toLocaleLowerCase(), entry);
			}
		}
	}
	return [...found.values()];
}

/**
 * Anniversaries on a date, shown from the year of their sheet or note and from the
 * year written in them. 29 February moves to the 28th in common years.
 *
 * Without a written year, the year of origin is that of the sheet or note. Items
 * with the same description are merged: a written year wins over an implied one,
 * and among implied ones the earliest wins.
 */
export function anniversariesOn<T extends SheetScope>(
	scopes: readonly T[],
	date: CalendarDate,
): { anniversary: Anniversary; scope: T }[] {
	const found = new Map<string, { anniversary: Anniversary; scope: T; written: boolean }>();
	for (const scope of scopes) {
		for (const entry of scope.sheet.anniversaries) {
			const day = Math.min(entry.day, daysInMonth(date.year, entry.month));
			const matches = entry.month === date.month && day === date.day;
			const first = Math.max(scope.year ?? 0, entry.year ?? 0);
			if (!matches || date.year < first) {
				continue;
			}
			const written = entry.year !== null;
			const anniversary = { ...entry, year: entry.year ?? scope.year };
			const key = (entry.description || entry.mark).toLocaleLowerCase();
			const previous = found.get(key);
			const wins =
				!previous ||
				written ||
				(!previous.written && (anniversary.year ?? 0) < (previous.anniversary.year ?? 0));
			if (wins) {
				found.set(key, { anniversary, scope, written });
			}
		}
	}
	return [...found.values()].map(({ anniversary, scope }) => ({ anniversary, scope }));
}
