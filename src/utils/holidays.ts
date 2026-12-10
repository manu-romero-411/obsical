/**
 * Parser for the yearly sheet of holidays and anniversaries:
 *
 *     # Holidays 2026
 *     ## Holidays
 *     - 01-01: New Year's Day
 *     ## Anniversaries
 *     - 1998-03-14 🎂 Ann's birthday
 *
 * Items under the anniversaries heading are anniversaries; dated items anywhere
 * else are holidays. This module has no Obsidian imports.
 */

import { type CalendarDate, daysInMonth, parseIsoDate, toIsoDate } from './dates';
import { listLines, plainText } from './events';
import { splitMark } from './markers';

export interface Anniversary {
	month: number;
	day: number;
	/** Year in which it happened, when known. */
	year: number | null;
	/** Emoji or `icon:<id>`. */
	mark: string;
	description: string;
	/** Zero-based line in the sheet. */
	line: number;
}

const DEFAULT_MARK = '📅';
const LEAP_YEAR = 2000;
const ENTRY = /^(?:(\d{4})-)?(\d{1,2})-(\d{1,2})(?!\d)\s*(?:[:\-–—]\s*)?(.*)$/;

/** Map from ISO date to holiday name (possibly empty) for the given year. */
export function parseHolidays(
	content: string,
	year: number,
	anniversarySections: ReadonlySet<string> = new Set(),
): Map<string, string> {
	const holidays = new Map<string, string>();
	for (const { text, section } of listLines(content)) {
		const match = ENTRY.exec(text);
		if (!match || (section !== null && anniversarySections.has(section))) {
			continue;
		}
		if (match[1] !== undefined && Number(match[1]) !== year) {
			continue;
		}
		const date = parseIsoDate(`${year}-${match[2] ?? ''}-${match[3] ?? ''}`);
		if (!date) {
			continue;
		}
		const key = toIsoDate(date);
		const names = [holidays.get(key), match[4]?.trim()].filter(Boolean);
		holidays.set(key, names.join(' / '));
	}
	return holidays;
}

export function parseAnniversaries(content: string, sections: ReadonlySet<string>): Anniversary[] {
	const anniversaries: Anniversary[] = [];
	for (const { text, section, line } of listLines(content)) {
		const match = section !== null && sections.has(section) ? ENTRY.exec(text) : null;
		if (!match) {
			continue;
		}
		const year = match[1] === undefined ? null : Number(match[1]);
		// Without a year, 29 February must still be accepted.
		const date = parseIsoDate(`${year ?? LEAP_YEAR}-${match[2] ?? ''}-${match[3] ?? ''}`);
		if (!date) {
			continue;
		}
		const { mark, rest } = splitMark(match[4] ?? '');
		anniversaries.push({
			month: date.month,
			day: date.day,
			year,
			mark: mark || DEFAULT_MARK,
			description: plainText(rest),
			line,
		});
	}
	return anniversaries;
}

/**
 * Whether it is celebrated on that date. It never appears before the year it
 * happened, and 29 February moves to the 28th in common years.
 */
export function isAnniversaryOn(anniversary: Anniversary, date: CalendarDate): boolean {
	if (anniversary.year !== null && date.year < anniversary.year) {
		return false;
	}
	const day = Math.min(anniversary.day, daysInMonth(date.year, anniversary.month));
	return date.month === anniversary.month && date.day === day;
}

/** Years elapsed on that date, or null when unknown or zero. */
export function yearsSince(anniversary: Anniversary, date: CalendarDate): number | null {
	return anniversary.year !== null && date.year > anniversary.year
		? date.year - anniversary.year
		: null;
}
