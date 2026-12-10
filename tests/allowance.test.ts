import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkAllowances, type MarkedDay, parseAllowances } from '../src/utils/allowance';
import { type CalendarDate, makeDate } from '../src/utils/dates';
import { isVacationLabel } from '../src/utils/vacations';

const SECTIONS = new Set(['reglas']);
const MARKERS = [
	{ value: '🌴', label: 'Vacaciones' },
	{ value: '🏠', label: 'Asuntos propios' },
	{ value: '⭐', label: 'Destacado' },
];

const parse = (lines: string[], year = 2026) =>
	parseAllowances(['## Reglas', ...lines].join('\n'), SECTIONS, year);

/** Marked days of one month, from `first` to `last`. */
const days = (year: number, month: number, first: number, last: number): MarkedDay[] =>
	Array.from({ length: last - first + 1 }, (_, index) => ({
		date: makeDate(year, month, first + index),
		values: ['🌴'],
	}));

const check = (lines: string[], marked: MarkedDay[], today: CalendarDate) =>
	checkAllowances(parse(lines).allowances, MARKERS, marked, () => false, today).map(
		({ kind, year, amount, limit }) => [kind, year, amount, limit],
	);

test('names that stand for days off', () => {
	const yes = ['Vacaciones', 'VACAS', 'Holiday', 'PTO', 'Día libre', 'dias  libres', 'Day off'];
	const no = ['Trabajo', 'Libre', 'Festivo', 'Optometrista', ''];
	assert.deepEqual(
		yes.map(isVacationLabel),
		yes.map(() => true),
	);
	assert.deepEqual(
		no.map(isVacationLabel),
		no.map(() => false),
	);
});

test('rules use month numbers and symbols', () => {
	const { allowances, invalidLines } = parse([
		'### 🌴🏖️ Vacaciones',
		'- days-per-year: 27',
		'- months-threshold:13',
		'- counted-days: all',
		'- months-07..08: >=15',
		'- each-month: <=10',
		'- months-12..01: >=2,<=8',
		'- month-13: <=1',
		'- month-julio: >=3',
		'- month-07: >= 15',
		'## Otra cosa',
		'- days-per-year: 99',
	]);
	assert.deepEqual(invalidLines, ['- month-julio: >=3', '- month-07: >= 15']);
	assert.equal(allowances.length, 1);
	const [rule] = allowances;
	assert.deepEqual(
		[rule?.marks, rule?.title, rule?.total, rule?.window, rule?.natural],
		[['🌴', '🏖️'], 'Vacaciones', 27, 13, true],
	);
	assert.deepEqual(
		rule?.limits.map(({ kind, amount, period }) => [kind, amount, period?.from, period?.to]),
		[
			['min', 15, 7, 8],
			['max', 10, undefined, undefined],
			['min', 2, 12, 13],
			['max', 8, 12, 13],
			['max', 1, 13, 13],
		],
	);
});

test('weekends and holidays do not count as working days', () => {
	// 1 to 14 June 2026 holds ten working days.
	const marked = days(2026, 6, 1, 14);
	const today = makeDate(2026, 6, 1);
	assert.deepEqual(check(['- days-per-year: 10'], marked, today), []);
	assert.deepEqual(check(['- days-per-year: 9'], marked, today), [['over', 2026, 10, 9]]);
	assert.deepEqual(check(['- days-per-year: 13', '- counted-days: all'], marked, today), [
		['over', 2026, 14, 13],
	]);
	const holiday = checkAllowances(
		parse(['- days-per-year: 9']).allowances,
		MARKERS,
		marked,
		(date) => date.day === 4,
		today,
	);
	assert.deepEqual(holiday, []);
});

test('a minimum warns when its time is over or it cannot be met', () => {
	const rules = ['- days-per-year: 20', '- months-07..08: >=15'];
	const early = makeDate(2026, 3, 1);
	assert.deepEqual(check(rules, [], early), []);
	// Seven days in June leave only thirteen for the summer.
	assert.deepEqual(check(rules, days(2026, 6, 1, 9), early), [['min', 2026, 0, 15]]);
	assert.deepEqual(check(rules, [], makeDate(2026, 9, 1)), [['min', 2026, 0, 15]]);
});

test('maximums apply to a period and to each month', () => {
	const rules = ['- each-month: <=4', '- months-06..07: <=6'];
	const marked = [...days(2026, 6, 1, 5), ...days(2026, 7, 6, 7)];
	assert.deepEqual(check(rules, marked, makeDate(2026, 6, 1)), [
		['max', 2026, 5, 4],
		['max', 2026, 7, 6],
	]);
});

test('January spends what is left of the previous year first', () => {
	const rules = (year: number) =>
		parse(['- days-per-year: 3', '- months-threshold: 13'], year).allowances;
	const both = [...rules(2026), ...rules(2027)];
	// Two working days in December and three in January: 2027 gets two of them.
	const marked = [...days(2026, 12, 1, 2), ...days(2027, 1, 11, 13)];
	const run = (extra: MarkedDay[], today: CalendarDate) =>
		checkAllowances(both, MARKERS, [...marked, ...extra], () => false, today).map(
			({ kind, year, amount }) => [kind, year, amount],
		);
	assert.deepEqual(run([], makeDate(2027, 1, 20)), []);
	assert.deepEqual(run(days(2027, 3, 1, 2), makeDate(2027, 1, 20)), [['over', 2027, 4]]);
	assert.deepEqual(run([], makeDate(2028, 3, 1)), [['expired', 2027, 1]]);
});

test('each heading counts its own markers', () => {
	const { allowances } = parse([
		'### 🌴',
		'- days-per-year: 5',
		'### Asuntos propios',
		'- days-per-year: 1',
	]);
	const marked = [...days(2026, 6, 1, 2), ...days(2026, 6, 8, 9)].map((day) => ({
		...day,
		values: day.date.day > 5 ? ['🏠'] : ['🌴', '⭐'],
	}));
	const found = checkAllowances(allowances, MARKERS, marked, () => false, makeDate(2026, 6, 1));
	assert.deepEqual(
		found.map(({ title, amount }) => [title, amount]),
		[['Asuntos propios', 2]],
	);
});

test('a missing key means that the limit does not exist', () => {
	const later = makeDate(2028, 6, 1);
	// No deadline: nothing expires, and what is left can be taken any later year.
	const open = parse(['- days-per-year: 3']).allowances;
	assert.equal(open[0]?.window, null);
	const run = (marked: MarkedDay[]) => checkAllowances(open, MARKERS, marked, () => false, later);
	assert.deepEqual(run([]), []);
	assert.deepEqual(run(days(2027, 3, 1, 5)), []);
	// No amount of days: only the written month limit applies.
	assert.deepEqual(check(['- month-06: <=9'], days(2026, 6, 1, 12), later), [
		['max', 2026, 10, 9],
	]);
	assert.deepEqual(check([], days(2026, 6, 1, 12), later), []);
});

test('month limits count the calendar, whatever balance pays the days', () => {
	const both = [
		...parse(['- days-per-year: 5'], 2026).allowances,
		...parse(['- days-per-year: 5', '- month-07: >=5'], 2027).allowances,
	];
	// 5 to 9 July 2027 are working days paid with what 2026 left over.
	const found = checkAllowances(
		both,
		MARKERS,
		days(2027, 7, 5, 9),
		() => false,
		makeDate(2027, 9, 1),
	);
	assert.deepEqual(found, []);
});
