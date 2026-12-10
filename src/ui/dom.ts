/** Small DOM and formatting helpers shared by the renderers. */

import { locale, t } from '../i18n';
import { type CalendarDate, isWeekend } from '../utils/dates';

export function toUtcDate(date: CalendarDate): Date {
	return new Date(Date.UTC(date.year, date.month - 1, date.day));
}

export function formatDate(date: CalendarDate, options: Intl.DateTimeFormatOptions): string {
	const formatter = new Intl.DateTimeFormat(locale(), { ...options, timeZone: 'UTC' });
	return formatter.format(toUtcDate(date));
}

export function capitalize(text: string): string {
	return text.charAt(0).toLocaleUpperCase(locale()) + text.slice(1);
}

/** Append the elapsed years, if any, to a description. */
export function withYears(text: string, years: number | null): string {
	if (years === null) {
		return text;
	}
	const elapsed = `(${t(years === 1 ? 'oneYear' : 'years', { count: years })})`;
	return text === '' ? elapsed : `${text} ${elapsed}`;
}

/** Class that shades a day: holidays win over days off, and these over weekends. */
export function dayTone(
	date: CalendarDate,
	day: { holiday: string | null; vacation: boolean },
	highlightWeekends: boolean,
): string | null {
	if (day.holiday !== null) {
		return 'is-holiday';
	}
	if (day.vacation) {
		return 'is-vacation';
	}
	return highlightWeekends && isWeekend(date) ? 'is-off' : null;
}

/** A button that does not let the click reach the editor underneath. */
export function createButton(
	parent: HTMLElement,
	key: string,
	cls: string,
	label: string,
	onClick: (event: MouseEvent) => void,
): HTMLButtonElement {
	const button = parent.createEl('button', { cls, attr: { type: 'button' } });
	button.setAttribute('aria-label', label);
	button.dataset.focusKey = key;
	button.addEventListener('click', (event) => {
		event.preventDefault();
		event.stopPropagation();
		onClick(event);
	});
	return button;
}
