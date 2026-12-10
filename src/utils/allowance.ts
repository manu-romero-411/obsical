/**
 * Rules about days off, written in the note of a year:
 *
 *     ## Rules
 *     ### 🌴 Vacation
 *     - days-per-year: 27
 *     - months-threshold: 13
 *     - months-07..08: >=15
 *     - each-month: <=10
 *
 * Neither keys nor values contain spaces, and they do not depend on the language
 * of the notes. A limit whose key is missing does not exist. The optional level 3
 * heading names the markers the rules apply to. Rules never block anything:
 * breaking them only produces a warning.
 *
 * This module has no Obsidian imports.
 */

import { type CalendarDate, daysInMonth, diffDays, isWeekend, makeDate } from './dates';
import { listLines } from './events';
import { type MarkerDefinition, parseMarkerData, splitMark } from './markers';
import { fold, markKey, vacationMarks } from './vacations';

/** Months counted from January of the year of the rule: 13 is the next January. */
export interface Period {
	from: number;
	to: number;
}

export interface Limit {
	kind: 'min' | 'max';
	amount: number;
	/** Null applies to every month of the window, one at a time. */
	period: Period | null;
}

export interface Allowance {
	year: number;
	/** Marks of the heading; empty when it has none. */
	marks: string[];
	/** Text of the heading without its marks; empty when there is none. */
	title: string;
	total: number | null;
	/** Months, from January of the year, to take its days; null has no deadline. */
	window: number | null;
	/** Count weekends and holidays too. */
	natural: boolean;
	limits: Limit[];
}

export interface ParsedAllowances {
	allowances: Allowance[];
	invalidLines: string[];
}

export interface MarkedDay {
	date: CalendarDate;
	values: string[];
}

export interface Violation {
	/** `over` the total, window `expired` with days left, or a period limit. */
	kind: 'over' | 'expired' | 'max' | 'min';
	year: number;
	title: string;
	/** Days taken, or left to take when expired. */
	amount: number;
	limit: number;
	period: Period | null;
}

const MONTHS_IN_YEAR = 12;
const MAX_WINDOW = 36;

/** Month `07`, or range `07..08`; `12..01` ends in the following year. */
function parsePeriod(text: string): Period | null {
	const match = /^(\d{1,2})(?:\.\.(\d{1,2}))?$/.exec(text);
	if (!match) {
		return null;
	}
	const from = Number(match[1]);
	let to = Number(match[2] ?? match[1]);
	if (to < from) {
		to += MONTHS_IN_YEAR;
	}
	return from >= 1 && to >= from && to <= MAX_WINDOW ? { from, to } : null;
}

/** Apply a `days-per-year`, `months-threshold` or `counted-days` item. */
function applyOption(allowance: Allowance, key: string, value: string): boolean {
	const amount = /^\d+$/.test(value) ? Number(value) : null;
	if (key === 'days-per-year' && amount !== null) {
		allowance.total = amount;
		return true;
	}
	if (key === 'months-threshold' && amount !== null && amount >= 1 && amount <= MAX_WINDOW) {
		allowance.window = amount;
		return true;
	}
	if (key === 'counted-days' && (value === 'all' || value === 'working')) {
		allowance.natural = value === 'all';
		return true;
	}
	return false;
}

/** Apply one `key: value` item to the allowance, or return false. */
function applyItem(allowance: Allowance, text: string): boolean {
	// The only space expected is the one after the colon.
	const match = /^([^\s:]+):\s*(\S+)$/.exec(text.trim().toLowerCase());
	const key = match?.[1] ?? '';
	const value = match?.[2] ?? '';
	if (applyOption(allowance, key, value)) {
		return true;
	}

	const each = key === 'each-month';
	const months = /^months?-(.+)$/.exec(key)?.[1];
	const period = months === undefined ? null : parsePeriod(months);
	if (period === null && !each) {
		return false;
	}
	const limits: Limit[] = [];
	for (const part of value.split(',')) {
		const found = /^(<=|>=)(\d+)$/.exec(part);
		if (!found) {
			return false;
		}
		const kind = found[1] === '>=' ? 'min' : 'max';
		limits.push({ kind, amount: Number(found[2]), period });
	}
	allowance.limits.push(...limits);
	return true;
}

/** Leading marks of a heading, and the rest of it. */
function headingMarks(heading: string): { marks: string[]; title: string } {
	const marks: string[] = [];
	let rest = heading;
	for (;;) {
		const found = splitMark(rest.replace(/^[\s,+]+/, ''));
		if (found.mark === '') {
			return { marks, title: found.rest.replace(/^[:\-–—]\s*/, '') };
		}
		marks.push(...parseMarkerData(found.mark));
		rest = found.rest;
	}
}

/** Allowances of the configured sections of the note of a year. */
export function parseAllowances(
	content: string,
	sections: ReadonlySet<string>,
	year: number,
): ParsedAllowances {
	const allowances = new Map<string, Allowance>();
	const invalidLines: string[] = [];
	for (const { text, section, group, source } of listLines(content)) {
		if (section === null || !sections.has(section)) {
			continue;
		}
		const heading = group ?? '';
		const allowance = allowances.get(heading) ?? {
			year,
			...headingMarks(heading),
			total: null,
			window: null,
			natural: false,
			limits: [],
		};
		allowances.set(heading, allowance);
		if (!applyItem(allowance, text)) {
			invalidLines.push(source.trim());
		}
	}
	return { allowances: [...allowances.values()], invalidLines };
}

/**
 * Markers an allowance applies to: those of its heading, else the one named like
 * the heading, else every marker for days off.
 */
export function marksOf(
	allowance: Allowance,
	definitions: readonly MarkerDefinition[],
): Set<string> {
	if (allowance.marks.length > 0) {
		return new Set(allowance.marks.map(markKey));
	}
	const title = fold(allowance.title);
	const named = definitions.filter((definition) => fold(definition.label) === title);
	return title !== '' && named.length > 0
		? new Set(named.map((definition) => markKey(definition.value)))
		: vacationMarks(definitions);
}

function monthOf(allowance: Allowance, date: CalendarDate): number {
	return (date.year - allowance.year) * 12 + date.month;
}

/** Last day of a month counted from January of that year. */
function monthEnd(year: number, month: number): CalendarDate {
	const first = makeDate(year, month, 1);
	return makeDate(first.year, first.month, daysInMonth(first.year, first.month));
}

/** Last day of the deadline, or of the year itself when there is none. */
export function windowEnd(allowance: Allowance): CalendarDate {
	return monthEnd(allowance.year, allowance.window ?? MONTHS_IN_YEAR);
}

/** Dates marked with any of those markers, in order. */
function markedDates(marks: ReadonlySet<string>, days: readonly MarkedDay[]): CalendarDate[] {
	return days
		.filter((day) => day.values.some((value) => marks.has(markKey(value))))
		.map((day) => day.date)
		.sort(diffDays);
}

/**
 * Take each date from the balance of one allowance. What is left of an earlier
 * year is used first, then the year of the date, and last an earlier year whose
 * deadline still covers it.
 */
function distribute(
	chain: readonly Allowance[],
	dates: readonly CalendarDate[],
	counts: (allowance: Allowance, date: CalendarDate) => boolean,
): Map<Allowance, number> {
	const used = new Map(chain.map((allowance) => [allowance, 0]));
	for (const date of dates) {
		const candidates = chain.filter((allowance) => {
			const month = monthOf(allowance, date);
			const open = allowance.window === null || month <= allowance.window;
			return month >= 1 && open && counts(allowance, date);
		});
		const pending = candidates.find(
			(allowance) =>
				allowance.year < date.year &&
				allowance.total !== null &&
				(used.get(allowance) ?? 0) < allowance.total,
		);
		const chosen =
			pending ??
			candidates.find((allowance) => allowance.year === date.year) ??
			candidates.filter((allowance) => allowance.window !== null).pop();
		if (chosen) {
			used.set(chosen, (used.get(chosen) ?? 0) + 1);
		}
	}
	return used;
}

/** Days of earlier years still available in a given month of this allowance. */
function carried(allowance: Allowance, month: number, used: Map<Allowance, number>): number {
	const start = makeDate(allowance.year, month, 1);
	return [...used].reduce((sum, [earlier, taken]) => {
		const open = earlier.window === null || diffDays(windowEnd(earlier), start) >= 0;
		const usable = earlier.year < allowance.year && earlier.total !== null && open;
		return usable ? sum + Math.max(0, (earlier.total ?? 0) - taken) : sum;
	}, 0);
}

/**
 * Compare an allowance with its balance and with the calendar: limits of months
 * count every marked date in them, whatever the balance it was taken from.
 */
function check(
	allowance: Allowance,
	balances: Map<Allowance, number>,
	dates: readonly CalendarDate[],
	today: CalendarDate,
): Violation[] {
	const { year, title, total, window } = allowance;
	const used = balances.get(allowance) ?? 0;
	const found: Violation[] = [];
	const add = (
		kind: Violation['kind'],
		amount: number,
		limit: number,
		period: Period | null,
	): void => {
		found.push({ kind, year, title, amount, limit, period });
	};
	if (total !== null && used > total) {
		add('over', used, total, null);
	}
	const closed = window !== null && diffDays(today, windowEnd(allowance)) > 0;
	if (total !== null && used < total && closed) {
		add('expired', total - used, total, null);
	}
	for (const { kind, amount, period } of allowance.limits) {
		const periods = period
			? [period]
			: Array.from({ length: window ?? MONTHS_IN_YEAR }, (_, index) => ({
					from: index + 1,
					to: index + 1,
				}));
		for (const span of periods) {
			const count = dates.filter((date) => {
				const month = monthOf(allowance, date);
				return month >= span.from && month <= span.to;
			}).length;
			if (kind === 'max') {
				if (count > amount) {
					add(kind, count, amount, span);
				}
				continue;
			}
			// A minimum is broken once its time is over, or it can no longer be met.
			const over = diffDays(today, monthEnd(year, span.to)) > 0;
			const impossible =
				total !== null &&
				count + Math.max(0, total - used) + carried(allowance, span.from, balances) <
					amount;
			if (count < amount && (over || impossible)) {
				add(kind, count, amount, span);
			}
		}
	}
	return found;
}

export function checkAllowances(
	allowances: readonly Allowance[],
	definitions: readonly MarkerDefinition[],
	days: readonly MarkedDay[],
	isHoliday: (date: CalendarDate) => boolean,
	today: CalendarDate,
): Violation[] {
	const chains = new Map<string, { marks: Set<string>; chain: Allowance[] }>();
	for (const allowance of [...allowances].sort((first, second) => first.year - second.year)) {
		const marks = marksOf(allowance, definitions);
		const key = [...marks].sort().join(' ');
		const entry = chains.get(key) ?? { marks, chain: [] };
		entry.chain.push(allowance);
		chains.set(key, entry);
	}
	const counts = (allowance: Allowance, date: CalendarDate): boolean =>
		allowance.natural || !(isWeekend(date) || isHoliday(date));
	return [...chains.values()].flatMap(({ marks, chain }) => {
		const dates = markedDates(marks, days);
		const balances = distribute(chain, dates, counts);
		const marker = definitions.find((definition) => marks.has(markKey(definition.value)));
		return chain.flatMap((allowance) => {
			// A heading made only of marks takes the name of the marker.
			const named = allowance.marks.length > 0 ? (marker?.label ?? '') : '';
			const title = allowance.title || named;
			const counted = dates.filter((date) => counts(allowance, date));
			return check(allowance, balances, counted, today).map((violation) => ({
				...violation,
				title,
			}));
		});
	});
}
