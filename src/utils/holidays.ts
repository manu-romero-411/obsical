/**
 * Parser for the yearly holidays file. Every list item starting with a date is a
 * holiday; any other line is free text:
 *
 *     - 01-01: New Year's Day
 *     - 2026-04-03: Good Friday
 *
 * This module has no Obsidian imports.
 */

import { parseIsoDate, toIsoDate } from './dates';

const ENTRY = /^\s*[-*+]\s+(?:(\d{4})-)?(\d{1,2})-(\d{1,2})(?!\d)\s*(?:[:\-–—]\s*)?(.*)$/;

/** Map from ISO date to holiday name (possibly empty) for the given year. */
export function parseHolidays(content: string, year: number): Map<string, string> {
	const holidays = new Map<string, string>();
	for (const line of content.split(/\r?\n/)) {
		const match = ENTRY.exec(line);
		if (!match || (match[1] !== undefined && Number(match[1]) !== year)) {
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
