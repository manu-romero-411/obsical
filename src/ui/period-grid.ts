/** Decade view: one button per year. */

import { addMonths, todayDate } from '../utils/dates';
import type { CalendarContext } from './context';
import { createButton } from './dom';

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
