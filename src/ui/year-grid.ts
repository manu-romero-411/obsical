/** Year view: twelve small months with a dot under the days that hold something. */

import type { CalendarDate } from '../utils/dates';
import { isSameDay, makeDate, toIsoDate, todayDate, weekDays } from '../utils/dates';
import type { CalendarContext, DayData } from './context';
import { setContextMenu } from './day-context-menu';
import { capitalize, createButton, dayTone, formatDate, withYears } from './dom';
import { yearsSince } from '../utils/holidays';
import { markerName } from './marker-view';

/** What the dot of a day stands for, used for the dot itself and for the tooltip. */
function contents(day: DayData, context: CalendarContext): string[] {
	const { markers, yearDotRecurring } = context.settings;
	return [
		...day.markers.map((value) => markerName(value, markers)),
		...day.anniversaries.map((item) =>
			withYears(item.description || item.mark, yearsSince(item, day.date)),
		),
		...day.events.filter((item) => !item.rule || yearDotRecurring).map((item) => item.title),
	];
}

function renderDay(grid: HTMLElement, day: DayData, context: CalendarContext): void {
	const { date } = day;
	const items = contents(day, context);
	const readable = formatDate(date, { day: 'numeric', month: 'long' });
	const label = [readable, day.holiday, ...items].filter(Boolean).join(' · ');
	const iso = toIsoDate(date);
	const cls = 'obsical-plain obsical-mini-day';
	const button = createButton(grid, `d${iso}`, cls, label, (event) => {
		context.openNote(date, event);
	});
	button.dataset.date = iso;
	setContextMenu(button, () => {
		const title = formatDate(date, { day: 'numeric', month: 'long', year: 'numeric' });
		context.openDayMenu(button, day, title);
	});
	const tone = dayTone(date, day, context.highlightWeekends);
	if (tone) {
		button.addClass(tone);
	}
	button.toggleClass('is-today', isSameDay(date, todayDate()));
	button.toggleClass('has-items', items.length > 0);
	button.createSpan({ text: String(date.day) });
}

function renderMonth(
	parent: HTMLElement,
	days: readonly DayData[],
	first: CalendarDate,
	context: CalendarContext,
): void {
	const month = parent.createDiv({ cls: 'obsical-mini-month' });
	const name = capitalize(formatDate(first, { month: 'long' }));
	const title = createButton(
		month,
		`p${first.month}`,
		'obsical-plain obsical-mini-title',
		name,
		() => {
			context.show('month', first);
		},
	);
	title.setText(name);

	const grid = month.createDiv({ cls: 'obsical-mini-grid' });
	const headings = weekDays(first, context.firstDay);
	for (const date of headings) {
		grid.createSpan({
			cls: 'obsical-mini-weekday',
			text: formatDate(date, { weekday: 'narrow' }),
		});
	}
	const start = headings.findIndex((date) => isSameDay(date, first));
	for (let blank = 0; blank < start; blank++) {
		grid.createSpan();
	}
	for (const day of days) {
		renderDay(grid, day, context);
	}
}

/** `months` holds the days of each month of the anchor year. */
export function renderYear(
	root: HTMLElement,
	months: readonly (readonly DayData[])[],
	context: CalendarContext,
): void {
	const parent = root.createDiv({ cls: 'obsical-year' });
	months.forEach((days, index) => {
		renderMonth(parent, days, makeDate(context.anchor.year, index + 1, 1), context);
	});
}
