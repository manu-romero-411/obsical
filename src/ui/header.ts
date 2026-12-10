/** Navigation bar: arrows, zoom-out title and view switches. */

import { setIcon } from 'obsidian';
import { locale, t } from '../i18n';
import { todayDate, weekDays, weekNumber } from '../utils/dates';
import type { CalendarContext, ViewMode } from './context';
import { capitalize, createButton, formatDate, toUtcDate } from './dom';

const PARENT_VIEW: Record<ViewMode, ViewMode | null> = {
	week: 'month',
	month: 'year',
	year: 'decade',
	decade: null,
};

function title(context: CalendarContext): string {
	const { anchor, view } = context;
	if (view === 'decade') {
		const start = anchor.year - (anchor.year % 10);
		return `${start} – ${start + 9}`;
	}
	if (view === 'year') {
		return String(anchor.year);
	}
	if (view === 'month') {
		return capitalize(formatDate(anchor, { month: 'long', year: 'numeric' }));
	}
	const days = weekDays(anchor, context.firstDay);
	const first = days[0] ?? anchor;
	const last = days[days.length - 1] ?? anchor;
	const range = new Intl.DateTimeFormat(locale(), {
		day: 'numeric',
		month: 'short',
		year: 'numeric',
		timeZone: 'UTC',
	}).formatRange(toUtcDate(first), toUtcDate(last));
	if (!context.weekNumbers) {
		return range;
	}
	const number = weekNumber(first, context.settings.weekNumbering);
	return `${range} · ${t('weekShort')}${number}`;
}

export function renderHeader(root: HTMLElement, context: CalendarContext): void {
	const header = root.createDiv({ cls: 'obsical-header' });
	const navigation = header.createDiv({ cls: 'obsical-navigation' });
	const previous = createButton(navigation, 'previous', 'clickable-icon', t('previous'), () => {
		context.shift(-1);
	});
	setIcon(previous, 'chevron-left');

	const parentView = PARENT_VIEW[context.view];
	const text = title(context);
	const label = parentView ? `${text}. ${t('zoomOut')}` : text;
	const zoom = createButton(navigation, 'title', 'obsical-title', label, () => {
		if (parentView) {
			context.show(parentView);
		}
	});
	zoom.setText(text);
	zoom.disabled = parentView === null;

	const next = createButton(navigation, 'next', 'clickable-icon', t('next'), () => {
		context.shift(1);
	});
	setIcon(next, 'chevron-right');

	const actions = header.createDiv({ cls: 'obsical-actions' });
	const { year } = context.anchor;
	const sheets = [
		{ key: 'sheet', icon: 'calendar-heart', label: t('openYearSheet', { year }), target: year },
		{ key: 'global-sheet', icon: 'globe', label: t('openGlobalSheet'), target: null },
	];
	for (const { key, icon, label: name, target } of sheets) {
		const button = createButton(actions, key, 'clickable-icon', name, (event) => {
			context.openSheet(target, event);
		});
		setIcon(button, icon);
	}
	for (const view of ['week', 'month', 'year'] as const) {
		const active = context.view === view;
		const cls = active ? 'obsical-switch is-active' : 'obsical-switch';
		const button = createButton(actions, view, cls, t(view), () => {
			context.show(view);
		});
		button.setText(t(view));
		button.setAttribute('aria-pressed', String(active));
	}
	const today = createButton(actions, 'today', 'obsical-today-button', t('today'), () => {
		const { view } = context;
		context.show(view === 'week' || view === 'year' ? view : 'month', todayDate());
	});
	today.setText(t('today'));
}
