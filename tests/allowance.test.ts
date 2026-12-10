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

test('rules are read in Spanish and English', () => {
	const { allowances, invalidLines } = parse([
		'### 🌴🏖️ Vacaciones',
		'- total: 27 días',
		'- plazo: 13',
		'- cómputo: naturales',
		'- Julio-Agosto: mínimo 15',
		'- each month: max 10',
		'- diciembre a enero: mín. 2, máx. 8',
		'- lo que sea: 3',
		'## Otra cosa',
		'- total: 99',
	]);
	assert.deepEqual(invalidLines, ['- lo que sea: 3']);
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
		],
	);
});

test('weekends and holidays do not count as working days', () => {
	// 1 to 14 June 2026 holds ten working days.
	const marked = days(2026, 6, 1, 14);
	const today = makeDate(2026, 6, 1);
	assert.deepEqual(check(['- total: 10'], marked, today), []);
	assert.deepEqual(check(['- total: 9'], marked, today), [['over', 2026, 10, 9]]);
	assert.deepEqual(check(['- total: 13', '- cómputo: naturales'], marked, today), [
		['over', 2026, 14, 13],
	]);
	const holiday = checkAllowances(
		parse(['- total: 9']).allowances,
		MARKERS,
		marked,
		(date) => date.day === 4,
		today,
	);
	assert.deepEqual(holiday, []);
});

test('a minimum warns when its time is over or it cannot be met', () => {
	const rules = ['- total: 20', '- julio-agosto: mínimo 15'];
	const early = makeDate(2026, 3, 1);
	assert.deepEqual(check(rules, [], early), []);
	// Seven days in June leave only thirteen for the summer.
	assert.deepEqual(check(rules, days(2026, 6, 1, 9), early), [['min', 2026, 0, 15]]);
	assert.deepEqual(check(rules, [], makeDate(2026, 9, 1)), [['min', 2026, 0, 15]]);
});

test('maximums apply to a period and to each month', () => {
	const rules = ['- cada mes: máximo 4', '- junio-julio: máximo 6'];
	const marked = [...days(2026, 6, 1, 5), ...days(2026, 7, 6, 7)];
	assert.deepEqual(check(rules, marked, makeDate(2026, 6, 1)), [
		['max', 2026, 5, 4],
		['max', 2026, 7, 6],
	]);
});

test('January spends what is left of the previous year first', () => {
	const rules = (year: number) => parse(['- total: 3', '- plazo: 13'], year).allowances;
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
	const { allowances } = parse(['### 🌴', '- total: 5', '### Asuntos propios', '- total: 1']);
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
