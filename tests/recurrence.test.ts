import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addDays, makeDate, toIsoDate } from '../src/utils/dates';
import { occursOn, parseRepeat, parseRules, setException } from '../src/utils/recurrence';

/** Occurrences of a single rule in December 2026, as days of the month. */
function december(fields: string, holidays: number[] = []): number[] {
	const [rule] = parseRules(`- Item [time:: 10:00] ${fields}`).rules;
	assert.ok(rule, fields);
	return Array.from({ length: 31 }, (_, index) => addDays(makeDate(2026, 12, 1), index))
		.filter((date) => occursOn(rule, date, holidays.includes(date.day)))
		.map((date) => date.day);
}

test('patterns', () => {
	assert.equal(december('[repeat:: daily]').length, 31);
	assert.deepEqual(december('[repeat:: weekly mon, thu]'), [3, 7, 10, 14, 17, 21, 24, 28, 31]);
	assert.deepEqual(december('[repetir:: semanal sábado y mié] [hasta:: 2026-12-10]'), [2, 5, 9]);
	assert.deepEqual(december('[repeat:: every 2 weeks tue] [from:: 2026-12-08]'), [8, 22]);
	assert.deepEqual(december('[repeat:: monthly 2nd mon]'), [14]);
	assert.deepEqual(december('[repeat:: mensual último jue]'), [31]);
	assert.deepEqual(december('[repeat:: monthly 15]'), [15]);
	assert.equal(december('[repeat:: laborables]', [8, 25]).length, 21);
});

test('every N weeks keeps its phase across years', () => {
	const [rule] = parseRules(
		'- A [time:: 8:00] [repeat:: every 2 weeks fri] [from:: 2026-12-25]',
	).rules;
	assert.ok(rule);
	assert.equal(occursOn(rule, makeDate(2027, 1, 1), false), false);
	assert.equal(occursOn(rule, makeDate(2027, 1, 8), false), true);
});

test('invalid rules are reported', () => {
	const lines = [
		'- No time [repeat:: daily]',
		'- Bad day [time:: 10:00] [repeat:: weekly funday]',
		'- No start [time:: 10:00] [repeat:: every 3 weeks mon]',
		'- Bad date [time:: 10:00] [repeat:: daily] [except:: 24/12/2026]',
		'- Not a rule [time:: 10:00]',
	];
	assert.equal(parseRules(lines.join('\n')).invalidLines.length, 4);
	assert.equal(parseRepeat('monthly 32'), null);
});

test('exceptions are added and removed without touching anything else', () => {
	const original = '# Rules\r\n\r\n- Gym [time:: 18:00] [repeat:: weekly mon]  \r\n- Other\r\n';
	const [rule] = parseRules(original).rules;
	assert.ok(rule);
	const first = setException(original, rule, makeDate(2026, 12, 21), true);
	assert.ok(first?.includes('[repeat:: weekly mon] [except:: 2026-12-21]\r\n- Other'));
	// The same, now stale, rule object still finds its line.
	const second = setException(first ?? '', rule, makeDate(2026, 12, 14), true);
	assert.ok(second?.includes('[except:: 2026-12-14, 2026-12-21]'));
	const [updated] = parseRules(second ?? '').rules;
	assert.deepEqual([...(updated?.except ?? [])], ['2026-12-14', '2026-12-21']);
	const third = setException(second ?? '', rule, makeDate(2026, 12, 14), false);
	const last = setException(third ?? '', rule, makeDate(2026, 12, 21), false);
	assert.equal(last, original.replace('mon]  ', 'mon]'));
});

test('a moved rule is found and a deleted one is not', () => {
	const [rule] = parseRules('- A [time:: 8:00] (repeat:: daily) (salvo:: 2026-1-5)').rules;
	assert.ok(rule);
	const moved = 'intro\n- B\n- A [time:: 8:00] (repeat:: daily) (salvo:: 2026-1-5)';
	const restored = setException(moved, rule, makeDate(2026, 1, 5), false);
	assert.equal(restored, 'intro\n- B\n- A [time:: 8:00] (repeat:: daily)');
	assert.equal(setException('- B', rule, makeDate(2026, 1, 6), true), null);
	assert.equal(toIsoDate(makeDate(2026, 1, 5)), '2026-01-05');
});
