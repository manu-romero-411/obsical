import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
	addMonths,
	daysInMonth,
	isLeapYear,
	makeDate,
	monthWeeks,
	parseIsoDate,
	toIsoDate,
	weekNumber,
	type Weekday,
} from '../src/utils/dates';
import { parseMarkerData, toggleMarker } from '../src/utils/markers';
import { parseBlock } from '../src/utils/block-options';

test('Gregorian leap years', () => {
	assert.deepEqual([1900, 2000, 2024, 2026].map(isLeapYear), [false, true, true, false]);
	assert.equal(daysInMonth(2028, 2), 29);
	assert.equal(daysInMonth(2100, 2), 28);
});

test('month arithmetic clamps the day', () => {
	assert.equal(toIsoDate(addMonths(makeDate(2028, 1, 31), 1)), '2028-02-29');
	assert.equal(toIsoDate(addMonths(makeDate(2026, 12, 15), 1)), '2027-01-15');
});

test('month grid covers every day exactly once for every first day', () => {
	for (let firstDay = 0; firstDay < 7; firstDay++) {
		for (let month = 1; month <= 12; month++) {
			const weeks = monthWeeks(2026, month, firstDay as Weekday);
			const inside = weeks.flat().filter((day) => day.month === month);
			assert.equal(inside.length, daysInMonth(2026, month));
			assert.ok(weeks.every((week) => week.length === 7));
		}
	}
});

test('week numbers', () => {
	assert.equal(weekNumber(makeDate(2026, 12, 28), 'iso'), 53);
	assert.equal(weekNumber(makeDate(2027, 1, 4), 'iso'), 1);
	assert.equal(weekNumber(makeDate(2024, 12, 30), 'iso'), 1);
	assert.equal(weekNumber(makeDate(2026, 12, 27), 'january'), 1);
	assert.equal(weekNumber(makeDate(2026, 1, 4), 'january'), 2);
});

test('date parsing rejects impossible dates', () => {
	assert.equal(parseIsoDate('2026-02-29'), null);
	assert.deepEqual(parseIsoDate('2026-12'), { year: 2026, month: 12, day: 1 });
});

test('marker data accepts lists and hand-written strings', () => {
	assert.deepEqual(parseMarkerData(['⭐', '⭐', 3, '']), ['⭐']);
	assert.deepEqual(parseMarkerData('🏃📚, icon:star 🇪🇸'), ['🏃', '📚', 'icon:star', '🇪🇸']);
	assert.deepEqual(parseMarkerData(null), []);
});

test('toggling keeps configured order and unknown values', () => {
	const definitions = [
		{ value: 'a', label: '' },
		{ value: 'b', label: '' },
	];
	assert.deepEqual(toggleMarker(['x', 'b'], 'a', true, definitions), ['a', 'b', 'x']);
	assert.deepEqual(toggleMarker(['a', 'x'], 'a', false, definitions), ['x']);
});

test('block options', () => {
	const { options, invalidLines } = parseBlock(
		'view: semana\nfirst-day = sunday\nweek-numbers: sí\ndate: 2026-03\nfoo: 1\nconstructor: 2',
	);
	assert.equal(options.view, 'week');
	assert.equal(options.firstDay, 0);
	assert.equal(options.weekNumbers, true);
	assert.equal(options.date?.month, 3);
	assert.deepEqual(invalidLines, ['foo: 1', 'constructor: 2']);
});
