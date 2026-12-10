import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
	formatDuration,
	parseDuration,
	parseEvents,
	parseSectionNames,
	parseTime,
} from '../src/utils/events';
import {
	anniversariesOn,
	holidaysOn,
	parseNoteAnniversaries,
	parseSheet,
	yearsSince,
} from '../src/utils/holidays';
import { makeDate } from '../src/utils/dates';
import { parseMarkerData, toggleMarker } from '../src/utils/markers';

test('times and durations', () => {
	assert.equal(parseTime('9:05'), 545);
	assert.equal(parseTime('24:00'), null);
	const durations = ['45', '45 min', '2h', '1,5h', '1h30', '1h 30m', '1:30', 'soon', '0'];
	assert.deepEqual(durations.map(parseDuration), [45, 45, 120, 90, 90, 90, 90, null, null]);
	assert.deepEqual([45, 60, 95].map(formatDuration), ['45m', '1h', '1h35']);
});

test('events come only from the configured sections and need a time', () => {
	const note = [
		'## Notes',
		'- Ignored [time:: 08:00]',
		'## tareas',
		'- [x] Call [[Ann|Annie]] (time:: 17:00)',
		'- **Dentist** [time:: 10:00] [duration:: 45m] [place:: x]',
		'- No time [duration:: 1h]',
		'- Bad time [time:: 25:00]',
		'```',
		'- Code [time:: 11:00]',
		'```',
		'### Subsection',
		'  1. Nested [time:: 12:00] [duration:: whatever]',
		'# Other',
		'- Outside [time:: 13:00]',
		'## Eventos ##',
		'* Cinema [hora:: 22:15] [duración:: 2h]',
	].join('\n');
	const events = parseEvents(note, parseSectionNames('Tareas, Eventos'));
	assert.deepEqual(
		events.map((event) => [event.title, event.start, event.duration, event.done]),
		[
			['Dentist [place:: x]', 600, 45, false],
			['Nested', 720, null, false],
			['Call Annie', 1020, null, true],
			['Cinema', 1335, 120, false],
		],
	);
	assert.equal(events[0]?.line, 4);
});

const SECTIONS = {
	holidays: parseSectionNames('Festivos'),
	anniversaries: parseSectionNames('Efemérides'),
};

function scope(year: number | null, lines: string[]) {
	return { year, sheet: parseSheet(lines.join('\n'), SECTIONS) };
}

test('sheets are split by their configured headings', () => {
	const { sheet } = scope(2026, [
		'- 01-02 Before any heading',
		'# Festivos 2026',
		'## Festivos',
		'### Nacionales',
		'- 01-01: Año Nuevo',
		'- 2026-1-6 Reyes',
		'- 02-30 Imposible',
		'## Notas',
		'- 03-03 Ignored',
		'## Efemérides',
		'- 1998-03-14 🎂 Cumpleaños de [[Ana]]',
		'- 07-20: icon:lucide-moon Luna',
		'- 11-02 🔧🔥 3 calderas',
		'- 02-29 Bisiesto',
	]);
	assert.deepEqual(
		sheet.holidays.map((item) => item.description),
		['Before any heading', 'Año Nuevo', 'Reyes'],
	);
	assert.deepEqual(
		sheet.anniversaries.map((item) => [item.year, item.mark, item.description]),
		[
			[1998, '🎂', 'Cumpleaños de Ana'],
			[null, 'icon:lucide-moon', 'Luna'],
			[null, '🔧🔥', '3 calderas'],
			[null, '📅', 'Bisiesto'],
		],
	);
});

test('yearly holidays stay in their year and global ones repeat', () => {
	const yearly = scope(2026, ['- 01-01 Año Nuevo', '- 2025-05-01 Copied', '- 04-03 Santo']);
	const global = scope(null, ['- 01-01 Año Nuevo', '- 1978-12-06 Constitución', '- 02-29 Leap']);
	const names = (year: number, month: number, day: number) =>
		holidaysOn([global, yearly], makeDate(year, month, day)).map((item) => item.description);
	assert.deepEqual(names(2026, 1, 1), ['Año Nuevo']);
	assert.deepEqual(names(2027, 1, 1), ['Año Nuevo']);
	assert.deepEqual(names(2026, 4, 3), ['Santo']);
	assert.deepEqual(names(2027, 4, 3), []);
	assert.deepEqual(names(2026, 5, 1), []);
	assert.deepEqual(names(1977, 12, 6), []);
	assert.deepEqual(names(2030, 12, 6), ['Constitución']);
	assert.deepEqual(names(2027, 2, 28), []);
});

test('anniversaries follow the same scopes and handle leap years', () => {
	const yearly = scope(2026, ['## Efemérides', '- 05-05 Since 2026']);
	const global = scope(null, ['## Efemérides', '- 1998-03-14 🎂 Ana', '- 2000-02-29 Leap']);
	const on = (year: number, month: number, day: number) =>
		anniversariesOn([global, yearly], makeDate(year, month, day)).map(
			({ anniversary }) => anniversary,
		);
	assert.equal(on(2026, 5, 5).length, 1);
	assert.equal(on(2025, 5, 5).length, 0);
	const [later] = on(2029, 5, 5);
	assert.ok(later);
	assert.equal(yearsSince(later, makeDate(2029, 5, 5)), 3);
	assert.equal(on(1997, 3, 14).length, 0);
	const [birthday] = on(2027, 3, 14);
	assert.ok(birthday);
	assert.equal(yearsSince(birthday, makeDate(2027, 3, 14)), 29);
	assert.equal(on(2027, 2, 28).length, 1);
	assert.equal(on(2028, 2, 28).length, 0);
	assert.equal(on(2028, 2, 29).length, 1);
});

test('daily notes hold anniversaries that repeat from their date', () => {
	const note = (year: number, lines: string[]) => ({
		year,
		sheet: {
			holidays: [],
			anniversaries: parseNoteAnniversaries(
				['## Efemérides', ...lines].join('\n'),
				SECTIONS.anniversaries,
				makeDate(year, 6, 19),
			),
		},
	});
	const first = note(2024, ['- 🎓 Graduación', '  - detail', '- ', '- Boda [year:: 1990]']);
	const copy = note(2025, ['- 🎓 graduación', '- Boda', '## Otra', '- Ignored']);
	assert.equal(first.sheet.anniversaries.length, 2);
	const on = (year: number) =>
		anniversariesOn([copy, first], makeDate(year, 6, 19)).map(({ anniversary }) => [
			anniversary.description,
			yearsSince(anniversary, makeDate(year, 6, 19)),
		]);
	assert.deepEqual(on(2023), []);
	assert.deepEqual(on(2024), [
		['Graduación', null],
		['Boda', 34],
	]);
	assert.deepEqual(on(2027), [
		['Graduación', 3],
		['Boda', 37],
	]);
});

test('yearly holidays do not repeat', () => {
	const yearly = scope(2026, ['- 04-03 Viernes Santo']);
	assert.equal(holidaysOn([yearly], makeDate(2026, 4, 3)).length, 1);
	assert.equal(holidaysOn([yearly], makeDate(2027, 4, 3)).length, 0);
});

test('a marker removed from the settings stays on its days', () => {
	const stored = parseMarkerData(['🏃', '📚']);
	const configured = [{ value: '📚', label: 'Study' }];
	assert.deepEqual(toggleMarker(stored, '📚', false, configured), ['🏃']);
});
