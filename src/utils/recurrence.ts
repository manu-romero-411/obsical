/**
 * Recurring tasks and events. Each rule is a list item of a single rules file:
 *
 *     - Gym [time:: 18:00] [duration:: 1h] [repeat:: weekly mon, thu]
 *
 * Optional fields are `from`, `until` and `except` (comma separated dates).
 * Occurrences are computed on demand and never written to daily notes.
 * This module has no Obsidian imports.
 */

import {
	type CalendarDate,
	daysInMonth,
	diffDays,
	parseIsoDate,
	startOfWeek,
	toIsoDate,
	type Weekday,
	weekdayOf,
} from './dates';
import { type CalendarEvent, listLines, parseItem } from './events';

export type Repeat =
	| { kind: 'daily' }
	| { kind: 'workdays' }
	| { kind: 'weekly'; interval: number; days: Weekday[] }
	/** `nth` is 1 to 5, or -1 for the last one of the month. */
	| { kind: 'monthlyWeekday'; nth: number; day: Weekday }
	| { kind: 'monthlyDay'; day: number };

export interface RecurringRule {
	/** Title, time, duration and the line of the rules file. */
	event: CalendarEvent;
	repeat: Repeat;
	from: CalendarDate | null;
	until: CalendarDate | null;
	/** ISO dates on which the occurrence is skipped. */
	except: Set<string>;
	/** The line without its exceptions; identifies the rule when rewriting. */
	key: string;
}

export interface ParsedRules {
	rules: RecurringRule[];
	/** Lines with a `repeat` field that could not be understood. */
	invalidLines: string[];
}

const REPEAT_KEYS = ['repeat', 'repetir'];
const FROM_KEYS = ['from', 'desde'];
const UNTIL_KEYS = ['until', 'hasta'];
const EXCEPT_KEYS = ['except', 'excepto', 'salvo'];

/** Day names without accents; any prefix of three letters or more is accepted. */
const DAY_NAMES: readonly (readonly string[])[] = [
	['sunday', 'domingo'],
	['monday', 'lunes'],
	['tuesday', 'martes'],
	['wednesday', 'miercoles'],
	['thursday', 'jueves'],
	['friday', 'viernes'],
	['saturday', 'sabado'],
];

const ORDINALS: Record<string, number> = {
	first: 1,
	second: 2,
	third: 3,
	fourth: 4,
	fifth: 5,
	last: -1,
	primer: 1,
	primero: 1,
	segundo: 2,
	tercer: 3,
	tercero: 3,
	cuarto: 4,
	quinto: 5,
	ultimo: -1,
};

function normalize(text: string): string {
	return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim().replace(/\s+/g, ' ');
}

function parseDay(text: string): Weekday | null {
	if (text.length < 3) {
		return null;
	}
	const index = DAY_NAMES.findIndex((names) => names.some((name) => name.startsWith(text)));
	return index < 0 ? null : (index as Weekday);
}

function parseDayList(text: string): Weekday[] | null {
	const days = text.split(/\s*(?:,|\band\b|\by\b)\s*|\s+/).filter(Boolean);
	const parsed = days.map(parseDay);
	if (parsed.length === 0 || parsed.includes(null)) {
		return null;
	}
	return [...new Set(parsed as Weekday[])];
}

function parseOrdinal(text: string): number | null {
	const numeric = /^([1-5])(?:st|nd|rd|th|º|o|\.)?$/.exec(text);
	if (numeric) {
		return Number(numeric[1]);
	}
	return Object.hasOwn(ORDINALS, text) ? (ORDINALS[text] ?? null) : null;
}

function parseMonthly(text: string): Repeat | null {
	if (/^\d{1,2}$/.test(text)) {
		const day = Number(text);
		return day >= 1 && day <= 31 ? { kind: 'monthlyDay', day } : null;
	}
	const [ordinal = '', name = '', ...rest] = text.split(' ');
	const nth = parseOrdinal(ordinal);
	const day = parseDay(name);
	return nth === null || day === null || rest.length > 0
		? null
		: { kind: 'monthlyWeekday', nth, day };
}

/** Parse the value of the `repeat` field, in English or Spanish. */
export function parseRepeat(value: string): Repeat | null {
	const text = normalize(value);
	if (/^(daily|diario|every day|cada dia)$/.test(text)) {
		return { kind: 'daily' };
	}
	if (/^(weekdays|workdays|laborables)$/.test(text)) {
		return { kind: 'workdays' };
	}
	const monthly = /^(?:monthly|mensual) (.+)$/.exec(text);
	if (monthly) {
		return parseMonthly(monthly[1] ?? '');
	}
	const weekly = /^(?:weekly|semanal|(?:every|cada) (\d+) (?:weeks|semanas)) (.+)$/.exec(text);
	if (!weekly) {
		return null;
	}
	const interval = Number(weekly[1] ?? 1);
	const days = parseDayList(weekly[2] ?? '');
	return days && interval >= 1 ? { kind: 'weekly', interval, days } : null;
}

const FIELD = /\[([^[\]():]+)::([^[\]]*)\]|\(([^[\]():]+)::([^()]*)\)/g;

function readFields(text: string): Map<string, string> {
	const fields = new Map<string, string>();
	for (const match of text.matchAll(FIELD)) {
		const key = (match[1] ?? match[3] ?? '').trim().toLowerCase();
		const value = (match[2] ?? match[4] ?? '').trim();
		const previous = fields.get(key);
		fields.set(key, previous ? `${previous}, ${value}` : value);
	}
	return fields;
}

function pick(fields: Map<string, string>, keys: readonly string[]): string | undefined {
	const found = keys.map((key) => fields.get(key)).filter((value) => value !== undefined);
	return found.length > 0 ? found.join(', ') : undefined;
}

function stripFields(text: string, keys: readonly string[]): string {
	return text.replace(FIELD, (field: string, first?: string, _value?: string, second?: string) =>
		keys.includes((first ?? second ?? '').trim().toLowerCase()) ? '' : field,
	);
}

function ruleKey(line: string): string {
	return stripFields(line, EXCEPT_KEYS).replace(/\s+/g, ' ').trim();
}

/** Return the dates of a comma separated list, or null if any of them is wrong. */
function parseDates(value: string): CalendarDate[] | null {
	const parts = value.split(/[,\s]+/).filter(Boolean);
	const dates = parts.map((part) => (part.length >= 8 ? parseIsoDate(part) : null));
	return dates.includes(null) ? null : (dates as CalendarDate[]);
}

function parseRule(text: string, line: number, source: string): RecurringRule | null {
	const fields = readFields(text);
	const repeat = parseRepeat(pick(fields, REPEAT_KEYS) ?? '');
	const own = [...REPEAT_KEYS, ...FROM_KEYS, ...UNTIL_KEYS, ...EXCEPT_KEYS];
	const event = parseItem(stripFields(text, own), ' ', line);
	const from = parseDates(pick(fields, FROM_KEYS) ?? '');
	const until = parseDates(pick(fields, UNTIL_KEYS) ?? '');
	const except = parseDates(pick(fields, EXCEPT_KEYS) ?? '');
	if (!repeat || !event || !from || !until || !except) {
		return null;
	}
	// "Every N weeks" needs a starting point to count from.
	if (repeat.kind === 'weekly' && repeat.interval > 1 && from.length === 0) {
		return null;
	}
	return {
		event,
		repeat,
		from: from[0] ?? null,
		until: until[0] ?? null,
		except: new Set(except.map(toIsoDate)),
		key: ruleKey(source),
	};
}

export function parseRules(content: string): ParsedRules {
	const rules: RecurringRule[] = [];
	const invalidLines: string[] = [];
	for (const { text, line, source } of listLines(content)) {
		if (pick(readFields(text), REPEAT_KEYS) === undefined) {
			continue;
		}
		const rule = parseRule(text, line, source);
		if (rule) {
			rules.push(rule);
		} else {
			invalidLines.push(source.trim());
		}
	}
	return { rules, invalidLines };
}

function matches(rule: RecurringRule, date: CalendarDate, holiday: boolean): boolean {
	const { repeat } = rule;
	const weekday = weekdayOf(date);
	switch (repeat.kind) {
		case 'daily':
			return true;
		case 'workdays':
			return weekday !== 0 && weekday !== 6 && !holiday;
		case 'weekly': {
			if (!repeat.days.includes(weekday)) {
				return false;
			}
			if (repeat.interval === 1 || !rule.from) {
				return true;
			}
			// Weeks are counted from Monday, whatever the calendar displays.
			const weeks = diffDays(startOfWeek(date, 1), startOfWeek(rule.from, 1)) / 7;
			return weeks % repeat.interval === 0;
		}
		case 'monthlyWeekday':
			if (weekday !== repeat.day) {
				return false;
			}
			return repeat.nth === -1
				? date.day + 7 > daysInMonth(date.year, date.month)
				: Math.ceil(date.day / 7) === repeat.nth;
		case 'monthlyDay':
			return date.day === repeat.day;
	}
}

/** Whether the pattern falls on that date, regardless of the exceptions. */
export function occursOn(rule: RecurringRule, date: CalendarDate, holiday: boolean): boolean {
	if (rule.from && diffDays(date, rule.from) < 0) {
		return false;
	}
	if (rule.until && diffDays(date, rule.until) > 0) {
		return false;
	}
	return matches(rule, date, holiday);
}

/** Rewrite the except field of one line, keeping everything else as it was. */
function withException(line: string, date: string, skipped: boolean): string {
	const fields = readFields(line);
	const dates = new Set((pick(fields, EXCEPT_KEYS) ?? '').split(/[,\s]+/).filter(Boolean));
	if (skipped) {
		dates.add(date);
	} else {
		dates.delete(date);
		// Hand-written dates may lack the leading zeros.
		for (const other of dates) {
			const parsed = parseIsoDate(other);
			if (parsed && toIsoDate(parsed) === date) {
				dates.delete(other);
			}
		}
	}
	const list = [...dates].sort().join(', ');

	let written = false;
	const result = line.replace(
		FIELD,
		(field: string, first?: string, _value?: string, second?: string) => {
			const key = (first ?? second ?? '').trim();
			if (!EXCEPT_KEYS.includes(key.toLowerCase())) {
				return field;
			}
			if (written || list === '') {
				return '';
			}
			written = true;
			return first === undefined ? `(${key}:: ${list})` : `[${key}:: ${list}]`;
		},
	);
	if (!written && list !== '') {
		return `${result.trimEnd()} [except:: ${list}]`;
	}
	return list === '' ? result.replace(/[ \t]+$/, '') : result;
}

/**
 * Add or remove an exception in the rules file. The rule is searched by content,
 * so edits made since it was read are respected. Returns null if it is gone.
 */
export function setException(
	content: string,
	rule: Pick<RecurringRule, 'key'> & { event: Pick<CalendarEvent, 'line'> },
	date: CalendarDate,
	skipped: boolean,
): string | null {
	const lines = content.split('\n');
	const isRule = (line: string | undefined): boolean =>
		line !== undefined && ruleKey(line) === rule.key;
	const index = isRule(lines[rule.event.line]) ? rule.event.line : lines.findIndex(isRule);
	const line = lines[index];
	if (line === undefined) {
		return null;
	}
	const ending = line.endsWith('\r') ? '\r' : '';
	const body = line.slice(0, line.length - ending.length);
	lines[index] = withException(body, toIsoDate(date), skipped) + ending;
	return lines.join('\n');
}
