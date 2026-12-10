/**
 * Pure Gregorian calendar arithmetic.
 *
 * Every computation goes through UTC timestamps so that daylight saving
 * transitions can never shift a date. This module has no Obsidian imports.
 */

/** A calendar day without time or time zone. `month` is 1-based. */
export interface CalendarDate {
	readonly year: number;
	readonly month: number;
	readonly day: number;
}

/** Day of week, 0 = Sunday ... 6 = Saturday. */
export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6;

export type WeekNumbering = 'iso' | 'january';

const MS_PER_DAY = 86_400_000;
const DAYS_PER_WEEK = 7;
const THURSDAY: Weekday = 4;

function toUtc(date: CalendarDate): number {
	return Date.UTC(date.year, date.month - 1, date.day);
}

function fromUtc(timestamp: number): CalendarDate {
	const value = new Date(timestamp);
	return {
		year: value.getUTCFullYear(),
		month: value.getUTCMonth() + 1,
		day: value.getUTCDate(),
	};
}

/** Build a date, normalizing overflow (month 13 becomes January of the next year). */
export function makeDate(year: number, month: number, day: number): CalendarDate {
	return fromUtc(Date.UTC(year, month - 1, day));
}

export function todayDate(now: Date = new Date()): CalendarDate {
	return { year: now.getFullYear(), month: now.getMonth() + 1, day: now.getDate() };
}

export function isLeapYear(year: number): boolean {
	return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function daysInMonth(year: number, month: number): number {
	return makeDate(year, month + 1, 0).day;
}

export function weekdayOf(date: CalendarDate): Weekday {
	return new Date(toUtc(date)).getUTCDay() as Weekday;
}

export function addDays(date: CalendarDate, amount: number): CalendarDate {
	return fromUtc(toUtc(date) + amount * MS_PER_DAY);
}

/** Move by whole months, clamping the day (31 January + 1 is the end of February). */
export function addMonths(date: CalendarDate, amount: number): CalendarDate {
	const target = makeDate(date.year, date.month + amount, 1);
	const day = Math.min(date.day, daysInMonth(target.year, target.month));
	return { year: target.year, month: target.month, day };
}

export function diffDays(later: CalendarDate, earlier: CalendarDate): number {
	return Math.round((toUtc(later) - toUtc(earlier)) / MS_PER_DAY);
}

export function isSameDay(first: CalendarDate, second: CalendarDate): boolean {
	return toUtc(first) === toUtc(second);
}

export function isWeekend(date: CalendarDate): boolean {
	const weekday = weekdayOf(date);
	return weekday === 0 || weekday === 6;
}

export function startOfWeek(date: CalendarDate, firstDay: Weekday): CalendarDate {
	const offset = (weekdayOf(date) - firstDay + DAYS_PER_WEEK) % DAYS_PER_WEEK;
	return addDays(date, -offset);
}

export function weekDays(date: CalendarDate, firstDay: Weekday): CalendarDate[] {
	const start = startOfWeek(date, firstDay);
	return Array.from({ length: DAYS_PER_WEEK }, (_, index) => addDays(start, index));
}

/** All the weeks (rows of seven days) needed to display a month. */
export function monthWeeks(year: number, month: number, firstDay: Weekday): CalendarDate[][] {
	const last = makeDate(year, month, daysInMonth(year, month));
	const weeks: CalendarDate[][] = [];
	let cursor = startOfWeek(makeDate(year, month, 1), firstDay);
	while (diffDays(last, cursor) >= 0) {
		weeks.push(weekDays(cursor, firstDay));
		cursor = addDays(cursor, DAYS_PER_WEEK);
	}
	return weeks;
}

/**
 * Week number of the row starting at `weekStart`.
 *
 * - `iso`: ISO 8601 number of the Thursday contained in the row, which matches
 *   the standard exactly for Monday-based weeks.
 * - `january`: the row containing 1 January is week 1.
 */
export function weekNumber(weekStart: CalendarDate, numbering: WeekNumbering): number {
	const firstDay = weekdayOf(weekStart);
	if (numbering === 'iso') {
		const thursday = addDays(weekStart, (THURSDAY - firstDay + DAYS_PER_WEEK) % DAYS_PER_WEEK);
		const january1 = makeDate(thursday.year, 1, 1);
		return Math.floor(diffDays(thursday, january1) / DAYS_PER_WEEK) + 1;
	}
	const year = addDays(weekStart, DAYS_PER_WEEK - 1).year;
	const firstWeek = startOfWeek(makeDate(year, 1, 1), firstDay);
	return diffDays(weekStart, firstWeek) / DAYS_PER_WEEK + 1;
}

export function toIsoDate(date: CalendarDate): string {
	const month = String(date.month).padStart(2, '0');
	const day = String(date.day).padStart(2, '0');
	return `${String(date.year).padStart(4, '0')}-${month}-${day}`;
}

/** Parse `YYYY`, `YYYY-MM` or `YYYY-MM-DD`; return null when it is not a real date. */
export function parseIsoDate(text: string): CalendarDate | null {
	const match = /^(\d{4})(?:-(\d{1,2})(?:-(\d{1,2}))?)?$/.exec(text.trim());
	if (!match) {
		return null;
	}
	const year = Number(match[1]);
	const month = Number(match[2] ?? 1);
	const day = Number(match[3] ?? 1);
	if (year < 100 || month < 1 || month > 12 || day < 1 || day > daysInMonth(year, month)) {
		return null;
	}
	return { year, month, day };
}
