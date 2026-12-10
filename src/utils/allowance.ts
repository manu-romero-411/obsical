/**
 * Rules about days off, written in the note of a year:
 *
 *     ## Rules
 *     ### 🌴 Vacation
 *     - total: 27
 *     - window: 13
 *     - july-august: min 15
 *     - each month: max 10
 *
 * The optional level 3 heading names the markers the rules apply to. Rules never
 * block anything: breaking them only produces a warning.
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
	/** Months, from January of the year, in which its days can be taken. */
	window: number;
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

const DEFAULT_WINDOW = 12;
const MAX_WINDOW = 36;

const MONTHS = [
	['enero', 'ene', 'january', 'jan'],
	['febrero', 'feb', 'february'],
	['marzo', 'mar', 'march'],
	['abril', 'abr', 'april', 'apr'],
	['mayo', 'may'],
	['junio', 'jun', 'june'],
	['julio', 'jul', 'july'],
	['agosto', 'ago', 'august', 'aug'],
	['septiembre', 'setiembre', 'sep', 'set', 'september'],
	['octubre', 'oct', 'october'],
	['noviembre', 'nov', 'november'],
	['diciembre', 'dic', 'december', 'dec'],
];

const TOTAL_KEYS = new Set(['total', 'dias', 'days']);
const WINDOW_KEYS = new Set(['plazo', 'window', 'meses', 'months']);
const COUNT_KEYS = new Set(['computo', 'count', 'counting']);
const EACH_KEYS = new Set(['cada mes', 'each month', 'every month']);
const NATURAL = new Set(['naturales', 'natural', 'calendar']);
const WORKING = new Set(['laborables', 'laborable', 'habiles', 'working', 'workdays']);

function monthNumber(name: string): number | null {
	const index = MONTHS.findIndex((names) => names.includes(name));
	return index < 0 ? null : index + 1;
}

/** `july` or `july-august`; a range such as `december-january` crosses the year. */
function parsePeriod(text: string): Period | null {
	const names = text.split(/\s*[-–—]\s*|\s+(?:a|to)\s+/);
	const from = monthNumber(names[0] ?? '');
	const to = monthNumber(names[names.length - 1] ?? '');
	if (names.length > 2 || from === null || to === null) {
		return null;
	}
	return { from, to: to < from ? to + 12 : to };
}

/** Apply one `key: value` item to the allowance, or return false. */
function applyItem(allowance: Allowance, text: string): boolean {
	const match = /^([^:]+):(.*)$/.exec(fold(text.replace(/[*_]/g, '')));
	const key = match?.[1]?.trim().replace(/\s+/g, ' ') ?? '';
	const value = match?.[2]?.trim() ?? '';
	const amount = /^(\d+)(?:\s*(?:dias?|days?|meses|mes|months?))?$/.exec(value)?.[1];

	if (TOTAL_KEYS.has(key)) {
		allowance.total = amount === undefined ? allowance.total : Number(amount);
		return amount !== undefined;
	}
	if (WINDOW_KEYS.has(key)) {
		const months = Number(amount);
		const valid = months >= 1 && months <= MAX_WINDOW;
		allowance.window = valid ? months : allowance.window;
		return valid;
	}
	if (COUNT_KEYS.has(key)) {
		allowance.natural = NATURAL.has(value);
		return NATURAL.has(value) || WORKING.has(value);
	}

	const period = EACH_KEYS.has(key) ? null : parsePeriod(key);
	if (period === null && !EACH_KEYS.has(key)) {
		return false;
	}
	const limits: Limit[] = [];
	for (const part of value.split(/\s*(?:,|;|\sy\s|\sand\s)\s*/)) {
		const limit = /^(min|minimo|minimum|max|maximo|maximum)\.?\s*(\d+)(?:\s*(?:dias?|days?))?$/;
		const found = limit.exec(part);
		if (!found) {
			return false;
		}
		const kind = found[1]?.startsWith('min') ? 'min' : 'max';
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
			window: DEFAULT_WINDOW,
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

export function windowEnd(allowance: Allowance): CalendarDate {
	return monthEnd(allowance.year, allowance.window);
}

/**
 * Give each marked day to one allowance of the same markers. Days left over from
 * an earlier year are used first, then those of the year of the date.
 */
function distribute(
	chain: readonly Allowance[],
	marks: ReadonlySet<string>,
	days: readonly MarkedDay[],
	isHoliday: (date: CalendarDate) => boolean,
): Map<Allowance, CalendarDate[]> {
	const taken = new Map(chain.map((allowance) => [allowance, [] as CalendarDate[]]));
	const marked = days
		.filter((day) => day.values.some((value) => marks.has(markKey(value))))
		.sort((first, second) => diffDays(first.date, second.date));
	for (const { date } of marked) {
		const free = isWeekend(date) || isHoliday(date);
		const candidates = chain.filter((allowance) => {
			const month = monthOf(allowance, date);
			return month >= 1 && month <= allowance.window && (allowance.natural || !free);
		});
		const pending = candidates.find(
			(allowance) =>
				allowance.year < date.year &&
				allowance.total !== null &&
				(taken.get(allowance)?.length ?? 0) < allowance.total,
		);
		const chosen =
			pending ??
			candidates.find((allowance) => allowance.year === date.year) ??
			candidates[candidates.length - 1];
		if (chosen) {
			taken.get(chosen)?.push(date);
		}
	}
	return taken;
}

function check(
	allowance: Allowance,
	dates: readonly CalendarDate[],
	today: CalendarDate,
): Violation[] {
	const { year, title, total } = allowance;
	const used = dates.length;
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
	if (total !== null && used < total && diffDays(today, windowEnd(allowance)) > 0) {
		add('expired', total - used, total, null);
	}
	for (const { kind, amount, period } of allowance.limits) {
		const periods = period
			? [period]
			: Array.from({ length: allowance.window }, (_, index) => ({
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
			const impossible = total !== null && total - (used - count) < amount;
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
	return [...chains.values()].flatMap(({ marks, chain }) => {
		const marker = definitions.find((definition) => marks.has(markKey(definition.value)));
		return [...distribute(chain, marks, days, isHoliday)].flatMap(([allowance, dates]) => {
			// A heading made only of marks takes the name of the marker.
			const named = allowance.marks.length > 0 ? (marker?.label ?? '') : '';
			const title = allowance.title || named;
			return check(allowance, dates, today).map((violation) => ({ ...violation, title }));
		});
	});
}
