/** Warnings about the rules for days off that are being broken. */

import type { DailyNotes, LoadedSheet } from '../data/daily-notes';
import { t } from '../i18n';
import type { ObsicalSettings } from '../settings';
import { checkAllowances, type Period, type Violation, windowEnd } from '../utils/allowance';
import { type CalendarDate, diffDays, makeDate, todayDate } from '../utils/dates';
import { holidaysOn } from '../utils/holidays';
import { formatDate } from './dom';

export interface Alerts {
	broken: string[];
	invalidLines: string[];
}

function monthName(year: number, month: number): string {
	const date = makeDate(year, month, 1);
	return formatDate(date, { month: 'long', year: date.year === year ? undefined : 'numeric' });
}

function periodName(year: number, { from, to }: Period): string {
	const first = monthName(year, from);
	return from === to ? first : `${first}–${monthName(year, to)}`;
}

function describe(violation: Violation, fallback: string): string {
	const { kind, year, title, amount, limit, period } = violation;
	const keys = {
		over: 'overTotal',
		expired: 'expired',
		max: 'overMax',
		min: 'underMin',
	} as const;
	return t(keys[kind], {
		year,
		title: title || fallback,
		amount,
		limit,
		period: period ? periodName(year, period) : '',
	});
}

/** Check the rules of the years whose window overlaps the period on screen. */
export async function loadAlerts(
	notes: DailyNotes,
	settings: ObsicalSettings,
	folder: string,
	sheets: readonly LoadedSheet[],
	range: { first: CalendarDate; last: CalendarDate },
): Promise<Alerts> {
	const years = await notes.allowances(folder);
	const allowances = years.flatMap((year) => year.allowances);
	const invalidLines = years
		.filter(({ year }) => year >= range.first.year - 1 && year <= range.last.year)
		.flatMap((year) => year.invalidLines);
	if (allowances.length === 0) {
		return { broken: [], invalidLines };
	}
	const visible = new Set(
		allowances
			.filter(
				(allowance) =>
					diffDays(range.last, makeDate(allowance.year, 1, 1)) >= 0 &&
					diffDays(windowEnd(allowance), range.first) >= 0,
			)
			.map((allowance) => allowance.year),
	);
	const violations = checkAllowances(
		allowances,
		settings.markers,
		notes.markedDays(folder),
		(date) => holidaysOn(sheets, date).length > 0,
		todayDate(),
	);
	return {
		broken: violations
			.filter((violation) => visible.has(violation.year))
			.map((violation) => describe(violation, t('daysOff'))),
		invalidLines,
	};
}
