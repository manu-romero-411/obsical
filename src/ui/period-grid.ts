/** Year view (months) and decade view (years). */

import { t } from '../i18n';
import { addMonths, daysInMonth, makeDate, todayDate } from '../utils/dates';
import type { CalendarContext } from './context';
import { capitalize, createButton, formatDate } from './dom';
import { renderMarker } from './marker-view';

/** Marker usage over one month. */
function summarize(
	context: CalendarContext,
	year: number,
	month: number,
): { days: number; totals: Map<string, number> } {
	const totals = new Map<string, number>();
	let days = 0;
	for (let day = 1; day <= daysInMonth(year, month); day++) {
		const values = context.markersOf({ year, month, day });
		days += values.length > 0 ? 1 : 0;
		for (const value of values) {
			totals.set(value, (totals.get(value) ?? 0) + 1);
		}
	}
	return { days, totals };
}

export function renderYear(root: HTMLElement, context: CalendarContext): void {
	const grid = root.createDiv({ cls: 'obsical-periods' });
	const today = todayDate();
	const { year } = context.anchor;
	for (let month = 1; month <= 12; month++) {
		const current = year === today.year && month === today.month;
		const target = current ? today : makeDate(year, month, 1);
		const name = capitalize(formatDate(target, { month: 'long' }));
		const { days, totals } = summarize(context, year, month);
		const label = `${name}. ${t('markedDays', { count: days })}`;
		const button = createButton(grid, `p${month}`, 'obsical-period', label, () => {
			context.show('month', target);
		});
		button.toggleClass('is-today', current);
		button.createDiv({ cls: 'obsical-period-name', text: name });
		const summary = button.createDiv({ cls: 'obsical-period-summary' });
		for (const [value, count] of [...totals].sort((a, b) => b[1] - a[1])) {
			const item = summary.createSpan({ cls: 'obsical-total' });
			renderMarker(item, value);
			item.createSpan({ text: String(count) });
		}
	}
}

export function renderDecade(root: HTMLElement, context: CalendarContext): void {
	const grid = root.createDiv({ cls: 'obsical-periods' });
	const today = todayDate();
	const { anchor } = context;
	const start = anchor.year - (anchor.year % 10);
	for (let year = start; year < start + 10; year++) {
		const target = addMonths(anchor, (year - anchor.year) * 12);
		const button = createButton(grid, `p${year}`, 'obsical-period', String(year), () => {
			context.show('year', target);
		});
		button.toggleClass('is-today', year === today.year);
		button.createDiv({ cls: 'obsical-period-name', text: String(year) });
	}
}
