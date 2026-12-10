/** Anniversaries of one day: emoji or icon followed by the description. */

import { t } from '../i18n';
import { toIsoDate } from '../utils/dates';
import { yearsSince } from '../utils/holidays';
import type { CalendarContext, DayData } from './context';
import { createButton } from './dom';
import { renderMarker } from './marker-view';

export function renderAnniversaries(
	cell: HTMLElement,
	day: DayData,
	context: CalendarContext,
): void {
	if (day.anniversaries.length === 0) {
		return;
	}
	const list = cell.createDiv({ cls: 'obsical-anniversaries' });
	day.anniversaries.forEach((anniversary, index) => {
		const years = yearsSince(anniversary, day.date);
		const parts = [anniversary.description];
		if (years !== null) {
			parts.push(`(${t(years === 1 ? 'oneYear' : 'years', { count: years })})`);
		}
		const text = parts.filter(Boolean).join(' ');
		const button = createButton(
			list,
			`a${toIsoDate(day.date)}-${index}`,
			'obsical-anniversary',
			text || anniversary.mark,
			(click) => {
				context.openEvent(anniversary.file, anniversary.line, click);
			},
		);
		renderMarker(button, anniversary.mark);
		button.createSpan({ cls: 'obsical-anniversary-text', text });
	});
}
