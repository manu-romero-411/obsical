/** Month and week views. */

import { setIcon } from 'obsidian';
import { t } from '../i18n';
import { isSameDay, isWeekend, toIsoDate, todayDate, weekNumber } from '../utils/dates';
import type { CalendarContext, DayData } from './context';
import { renderAnniversaries } from './anniversary-list';
import { createButton, formatDate } from './dom';
import { renderEvents } from './event-list';
import { markerName, renderMarker } from './marker-view';

export function renderDayGrid(
	root: HTMLElement,
	weeks: readonly (readonly DayData[])[],
	context: CalendarContext,
): void {
	const numbers = context.weekNumbers && context.view === 'month';
	const grid = root.createDiv({ cls: 'obsical-grid' });
	grid.toggleClass('has-week-numbers', numbers);

	if (numbers) {
		grid.createDiv({ cls: 'obsical-weekday', text: t('weekShort') });
	}
	for (const { date } of weeks[0] ?? []) {
		const heading = grid.createDiv({
			cls: 'obsical-weekday',
			text: formatDate(date, { weekday: 'short' }),
		});
		heading.toggleClass('is-off', context.highlightWeekends && isWeekend(date));
	}

	for (const week of weeks) {
		if (numbers) {
			renderWeekNumber(grid, week, context);
		}
		for (const day of week) {
			renderDay(grid, day, context);
		}
	}
}

function renderWeekNumber(
	grid: HTMLElement,
	week: readonly DayData[],
	context: CalendarContext,
): void {
	const start = week[0]?.date ?? context.anchor;
	const number = weekNumber(start, context.settings.weekNumbering);
	const cell = grid.createDiv({ cls: 'obsical-week-number' });
	const label = t('openWeek', { number });
	const button = createButton(cell, `w${toIsoDate(start)}`, 'obsical-plain', label, () => {
		context.show('week', start);
	});
	button.setText(String(number));
}

function renderDay(grid: HTMLElement, day: DayData, context: CalendarContext): void {
	const { date } = day;
	const outside = context.view === 'month' && date.month !== context.anchor.month;
	// Weekends and holidays share one style, so overlapping them changes nothing.
	const off = (context.highlightWeekends && isWeekend(date)) || day.holiday !== null;
	const cell = grid.createDiv({ cls: 'obsical-day' });
	cell.toggleClass('is-outside', outside);
	cell.toggleClass('is-off', off);
	if (outside && !context.adjacentDays) {
		return;
	}
	const iso = toIsoDate(date);
	cell.dataset.date = iso;
	cell.toggleClass('is-today', isSameDay(date, todayDate()));
	cell.toggleClass('has-note', day.file !== null);

	const readable = formatDate(date, { day: 'numeric', month: 'long', year: 'numeric' });
	const head = cell.createDiv({ cls: 'obsical-day-head' });
	// First in the head, as it floats and the rest flows around it.
	const menu = createButton(
		head,
		`m${iso}`,
		'clickable-icon obsical-day-menu',
		t('editMarkers', { date: readable }),
		() => {
			context.openDayMenu(menu, day, readable);
		},
	);
	setIcon(menu, 'chevron-down');
	const openLabel = t('openNote', { date: readable });
	const number = createButton(
		head,
		`n${iso}`,
		'obsical-plain obsical-day-number',
		day.holiday ? `${day.holiday}. ${openLabel}` : openLabel,
		(event) => {
			context.openNote(date, event);
		},
	);
	number.setText(String(date.day));
	// Only visible when the week view is stacked on narrow screens.
	head.createSpan({ cls: 'obsical-day-name', text: formatDate(date, { weekday: 'short' }) });
	// In line with the number, wrapping when they do not fit.
	for (const value of day.markers) {
		const marker = renderMarker(head, value);
		marker.setAttribute('aria-label', markerName(value, context.settings.markers));
	}

	if (day.holiday && context.view === 'week') {
		cell.createDiv({ cls: 'obsical-holiday-name', text: day.holiday });
	}
	renderAnniversaries(cell, day, context);
	renderEvents(cell, day, context);
}
