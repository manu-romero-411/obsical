/** Parser for the body of an `obsical` code block. This module has no Obsidian imports. */

import type { ViewMode } from '../ui/context';
import { parseIsoDate, type CalendarDate, type Weekday } from './dates';

export interface BlockOptions {
	view?: ViewMode;
	date?: CalendarDate;
	folder?: string;
	firstDay?: Weekday;
	weekNumbers?: boolean;
	highlightWeekends?: boolean;
	adjacentDays?: boolean;
	showEvents?: boolean;
	showHolidays?: boolean;
	showAnniversaries?: boolean;
}

export interface ParsedBlock {
	options: BlockOptions;
	/** Source lines that could not be understood. */
	invalidLines: string[];
}

const VIEWS: Record<string, ViewMode> = {
	week: 'week',
	semana: 'week',
	month: 'month',
	mes: 'month',
	year: 'year',
	año: 'year',
	decade: 'decade',
	década: 'decade',
};

const WEEKDAYS: Record<string, Weekday> = {
	sunday: 0,
	domingo: 0,
	monday: 1,
	lunes: 1,
	tuesday: 2,
	martes: 2,
	wednesday: 3,
	miércoles: 3,
	thursday: 4,
	jueves: 4,
	friday: 5,
	viernes: 5,
	saturday: 6,
	sábado: 6,
};

const BOOLEANS: Record<string, boolean> = {
	true: true,
	yes: true,
	sí: true,
	false: false,
	no: false,
};

type Setter = (options: BlockOptions, value: string) => boolean;

function lookup<T>(table: Record<string, T>, value: string): T | undefined {
	const key = value.toLowerCase();
	return Object.hasOwn(table, key) ? table[key] : undefined;
}

type BooleanOption =
	| 'weekNumbers'
	| 'highlightWeekends'
	| 'adjacentDays'
	| 'showEvents'
	| 'showHolidays'
	| 'showAnniversaries';

function booleanSetter(key: BooleanOption): Setter {
	return (options, value) => {
		const parsed = lookup(BOOLEANS, value);
		if (parsed === undefined) {
			return false;
		}
		options[key] = parsed;
		return true;
	};
}

const SETTERS: Record<string, Setter> = {
	view: (options, value) => {
		const view = lookup(VIEWS, value);
		if (view) {
			options.view = view;
		}
		return view !== undefined;
	},
	date: (options, value) => {
		if (value.toLowerCase() === 'today') {
			return true;
		}
		const date = parseIsoDate(value);
		if (date) {
			options.date = date;
		}
		return date !== null;
	},
	folder: (options, value) => {
		options.folder = value;
		return true;
	},
	'first-day': (options, value) => {
		const weekday = lookup(WEEKDAYS, value);
		if (weekday !== undefined) {
			options.firstDay = weekday;
		}
		return weekday !== undefined;
	},
	'week-numbers': booleanSetter('weekNumbers'),
	weekends: booleanSetter('highlightWeekends'),
	'adjacent-days': booleanSetter('adjacentDays'),
	events: booleanSetter('showEvents'),
	holidays: booleanSetter('showHolidays'),
	anniversaries: booleanSetter('showAnniversaries'),
};

/** Accepts `key: value` or `key = value`; blank lines and `#` comments are ignored. */
export function parseBlock(source: string): ParsedBlock {
	const options: BlockOptions = {};
	const invalidLines: string[] = [];
	for (const rawLine of source.split('\n')) {
		const line = rawLine.trim();
		if (line === '' || line.startsWith('#')) {
			continue;
		}
		const match = /^([\w-]+)\s*[:=]\s*(.*)$/.exec(line);
		const setter = match ? lookup(SETTERS, match[1] ?? '') : undefined;
		if (!setter?.(options, (match?.[2] ?? '').trim())) {
			invalidLines.push(line);
		}
	}
	return { options, invalidLines };
}
