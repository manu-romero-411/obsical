/** The timed items of one day: start capsule, duration capsule and title. */

import { t } from '../i18n';
import { formatDuration, formatTime } from '../utils/events';
import { toIsoDate } from '../utils/dates';
import type { CalendarContext, DayData } from './context';
import { createButton } from './dom';

export function renderEvents(cell: HTMLElement, day: DayData, context: CalendarContext): void {
	const { file, events, date } = day;
	if (!file || events.length === 0) {
		return;
	}
	const list = cell.createDiv({ cls: 'obsical-events' });
	const limit = context.view === 'month' ? context.settings.maxEvents : 0;
	const visible = limit > 0 ? events.slice(0, limit) : events;

	for (const event of visible) {
		const start = formatTime(event.start);
		const duration = event.duration === null ? '' : formatDuration(event.duration);
		const description = [start, duration, event.title].filter(Boolean).join(' · ');
		const button = createButton(
			list,
			`e${toIsoDate(date)}-${event.line}`,
			'obsical-event',
			t('openEvent', { title: description }),
			(click) => {
				context.openEvent(file, event.line, click);
			},
		);
		button.toggleClass('is-done', event.done);
		button.createSpan({ cls: 'obsical-capsule obsical-start', text: start });
		if (duration) {
			button.createSpan({ cls: 'obsical-capsule obsical-duration', text: duration });
		}
		button.createSpan({ cls: 'obsical-event-title', text: event.title });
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
