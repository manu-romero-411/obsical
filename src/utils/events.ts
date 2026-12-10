/**
 * Parser for the timed tasks and events written in daily notes.
 *
 * An item is a list entry under one of the configured level 2 headings, with a
 * mandatory start time and an optional duration written as inline fields:
 *
 *     - [ ] Dentist [time:: 10:00] [duration:: 45m]
 *
 * This module has no Obsidian imports.
 */

export interface CalendarEvent {
	title: string;
	/** Start time in minutes after midnight. */
	start: number;
	/** Estimated duration in minutes, or null when not given. */
	duration: number | null;
	/** Whether the item is a checked task. */
	done: boolean;
	/** Zero-based line in the note. */
	line: number;
}

const TIME_KEYS = new Set(['time', 'start', 'hora', 'inicio']);
const DURATION_KEYS = new Set(['duration', 'dur', 'duración', 'duracion']);

const LIST_ITEM = /^\s*(?:[-*+]|\d+[.)])\s+(?:\[(.)\]\s+)?(.*)$/;
const INLINE_FIELD = /\[([^[\]():]+)::([^[\]]*)\]|\(([^[\]():]+)::([^()]*)\)/g;
const FENCE = /^\s*(`{3,}|~{3,})/;

export function parseSectionNames(setting: string): Set<string> {
	const names = setting.split(',').map((name) => name.trim().toLocaleLowerCase());
	return new Set(names.filter((name) => name !== ''));
}

/** Accepts `9:05` or `09:05`. */
export function parseTime(text: string): number | null {
	const match = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(text.trim());
	return match ? Number(match[1]) * 60 + Number(match[2]) : null;
}

/** Accepts `45`, `45m`, `45 min`, `2h`, `1.5h`, `1h30`, `1h 30m` and `1:30`. */
export function parseDuration(text: string): number | null {
	const value = text.trim().toLowerCase().replace(',', '.');
	const clock = /^(\d{1,3}):([0-5]\d)$/.exec(value);
	if (clock) {
		return Number(clock[1]) * 60 + Number(clock[2]) || null;
	}
	const minutes = /^(\d+)\s*(?:m|min|mins)?$/.exec(value);
	if (minutes) {
		return Number(minutes[1]) || null;
	}
	const hours = /^(\d+(?:\.\d+)?)\s*h(?:\s*(\d{1,2})\s*(?:m|min|mins)?)?$/.exec(value);
	if (hours) {
		return Math.round(Number(hours[1]) * 60) + Number(hours[2] ?? 0) || null;
	}
	return null;
}

export function formatTime(minutes: number): string {
	const hours = String(Math.floor(minutes / 60)).padStart(2, '0');
	return `${hours}:${String(minutes % 60).padStart(2, '0')}`;
}

export function formatDuration(minutes: number): string {
	const hours = Math.floor(minutes / 60);
	const rest = minutes % 60;
	if (hours === 0) {
		return `${rest}m`;
	}
	return rest === 0 ? `${hours}h` : `${hours}h${String(rest).padStart(2, '0')}`;
}

/** Reduce inline Markdown to the text a reader would see. */
export function plainText(markdown: string): string {
	return markdown
		.replace(/!?\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, '$1')
		.replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
		.replace(/(\*\*|__|~~|==|`)(.+?)\1/g, '$2')
		.replace(/(^|\s)\*([^*]+)\*(?=\s|$)/g, '$1$2')
		.replace(/\s\^[\w-]+\s*$/, '')
		.replace(/\s+/g, ' ')
		.trim();
}

export function parseItem(text: string, status: string, line: number): CalendarEvent | null {
	let start: number | null = null;
	let duration: number | null = null;
	const rest = text.replace(
		INLINE_FIELD,
		(field: string, key1?: string, value1?: string, key2?: string, value2?: string) => {
			const key = (key1 ?? key2 ?? '').trim().toLowerCase();
			const value = value1 ?? value2 ?? '';
			if (TIME_KEYS.has(key)) {
				start = parseTime(value);
				return '';
			}
			if (DURATION_KEYS.has(key)) {
				duration = parseDuration(value);
				return '';
			}
			return field;
		},
	);
	if (start === null) {
		return null;
	}
	return {
		title: plainText(rest),
		start,
		duration,
		done: status.toLowerCase() === 'x',
		line,
	};
}

export interface ListLine {
	/** Item text without the list marker and checkbox. */
	text: string;
	status: string;
	line: number;
	source: string;
	/** Level 2 heading the item is under, lower-cased, or null. */
	section: string | null;
	/** Level 3 heading the item is under, as written, or null. */
	group: string | null;
}

/** List items of a note, skipping fenced code blocks. */
export function listLines(content: string): ListLine[] {
	const items: ListLine[] = [];
	let section: string | null = null;
	let group: string | null = null;
	let fence = '';
	content.split(/\r?\n/).forEach((source, line) => {
		const marker = FENCE.exec(source)?.[1];
		if (fence !== '') {
			// A fence is closed by the same character, repeated at least as often.
			if (marker?.startsWith(fence)) {
				fence = '';
			}
			return;
		}
		if (marker) {
			fence = marker;
			return;
		}
		const heading = /^(#{1,6})\s+(.*?)(?:\s+#+)?\s*$/.exec(source);
		if (heading) {
			const level = heading[1]?.length ?? 0;
			if (level <= 2) {
				section = level === 2 ? (heading[2] ?? '').toLocaleLowerCase() : null;
				group = null;
			} else if (level === 3) {
				group = heading[2] ?? '';
			}
			return;
		}
		const item = LIST_ITEM.exec(source);
		if (item) {
			const text = item[2] ?? '';
			items.push({ text, status: item[1] ?? ' ', line, source, section, group });
		}
	});
	return items;
}

/** Timed items of the configured sections, sorted by start time. */
export function parseEvents(content: string, sections: ReadonlySet<string>): CalendarEvent[] {
	return listLines(content)
		.filter((item) => item.section !== null && sections.has(item.section))
		.flatMap((item) => parseItem(item.text, item.status, item.line) ?? [])
		.sort((first, second) => first.start - second.start);
}
