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
	isAnniversaryOn,
	parseAnniversaries,
	parseHolidays,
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

test('holidays', () => {
	const holidays = parseHolidays(
		[
			'# National',
			'- 01-01: New Year',
			'- 2026-1-6 Epiphany',
			'- 02-29: Not in 2026',
			'- 2027-05-01: Other year',
			'- 08-15',
			'- 01-01 - Second name',
			'Free text 03-03',
		].join('\n'),
		2026,
	);
	assert.deepEqual(
		[...holidays],
		[
			['2026-01-01', 'New Year / Second name'],
			['2026-01-06', 'Epiphany'],
			['2026-08-15', ''],
		],
	);
});

test('anniversaries are separate from holidays', () => {
	const sheet = [
		'# Festivos 2026',
		'## Festivos',
		'- 01-01: Año Nuevo',
		'## Efemérides',
		'- 1998-03-14 🎂 Cumpleaños de [[Ana]]',
		'- 07-20: icon:lucide-moon Luna',
		'- 02-29 Bisiesto',
		'- 11-02 🔧🔥 3 calderas',
		'- 02-30 Imposible',
	].join('\n');
	const sections = parseSectionNames('Efemérides');
	assert.deepEqual([...parseHolidays(sheet, 2026, sections).keys()], ['2026-01-01']);
	const items = parseAnniversaries(sheet, sections);
	assert.deepEqual(
		items.map((item) => [item.year, item.mark, item.description]),
		[
			[1998, '🎂', 'Cumpleaños de Ana'],
			[null, 'icon:lucide-moon', 'Luna'],
			[null, '📅', 'Bisiesto'],
			[null, '🔧🔥', '3 calderas'],
		],
	);
	const [birthday, , leap] = items;
	assert.ok(birthday && leap);
	assert.equal(isAnniversaryOn(birthday, makeDate(1997, 3, 14)), false);
	assert.equal(isAnniversaryOn(birthday, makeDate(2027, 3, 14)), true);
	assert.equal(yearsSince(birthday, makeDate(2027, 3, 14)), 29);
	assert.equal(yearsSince(birthday, makeDate(1998, 3, 14)), null);
	assert.equal(isAnniversaryOn(leap, makeDate(2027, 2, 28)), true);
	assert.equal(isAnniversaryOn(leap, makeDate(2028, 2, 28)), false);
	assert.equal(isAnniversaryOn(leap, makeDate(2028, 2, 29)), true);
});

test('a marker removed from the settings stays on its days', () => {
	const stored = parseMarkerData(['🏃', '📚']);
	const configured = [{ value: '📚', label: 'Study' }];
	assert.deepEqual(toggleMarker(stored, '📚', false, configured), ['🏃']);
});
