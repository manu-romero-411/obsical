/** The timed items of one day: start capsule, duration capsule and title. */

import { setIcon } from 'obsidian';
import { t } from '../i18n';
import { formatDuration, formatTime } from '../utils/events';
import { toIsoDate } from '../utils/dates';
import type { CalendarContext, DayData } from './context';
import { createButton } from './dom';

export function renderEvents(cell: HTMLElement, day: DayData, context: CalendarContext): void {
	const { events, date } = day;
	if (events.length === 0) {
		return;
	}
	const list = cell.createDiv({ cls: 'obsical-events' });
	const limit = context.view === 'month' ? context.settings.maxEvents : 0;
	const visible = limit > 0 ? events.slice(0, limit) : events;

	for (const event of visible) {
		const start = formatTime(event.start);
		const duration = event.duration === null ? '' : formatDuration(event.duration);
		const description = [start, duration, event.title].filter(Boolean).join(' · ');
		const recurring = event.rule !== null;
		const label = recurring
			? `${t('recurringItem')}: ${description}`
			: t('openEvent', { title: description });
		const key = `${recurring ? 'r' : 'e'}${toIsoDate(date)}-${event.line}`;
		const button: HTMLButtonElement = createButton(
			list,
			key,
			'obsical-event',
			label,
			(click) => {
				if (recurring) {
					context.openRecurringMenu(button, event, date);
				} else {
					context.openEvent(event.file, event.line, click);
				}
			},
		);
		button.toggleClass('is-done', event.done);
		button.createSpan({ cls: 'obsical-capsule obsical-start', text: start });
		if (duration) {
			button.createSpan({ cls: 'obsical-capsule obsical-duration', text: duration });
		}
		const title = button.createSpan({ cls: 'obsical-event-title' });
		if (recurring) {
			setIcon(title.createSpan({ cls: 'obsical-repeat' }), 'repeat');
		}
		title.appendText(event.title);
	}

	const hidden = events.length - visible.length;
	if (hidden > 0) {
		const text = t('moreEvents', { count: hidden });
		const more = createButton(list, `x${toIsoDate(date)}`, 'obsical-plain', text, () => {
			context.show('week', date);
		});
		more.addClass('obsical-more');
		more.setText(text);
	}
}
