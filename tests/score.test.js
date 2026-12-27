import test from 'node:test';
import assert from 'node:assert/strict';
import { checkId, goalShare, habitScore, monthScore, oneRepMax } from '../js/score.js';
import { emptyData, readBackup } from '../js/store.js';

function setup(freq, days, start = '2026-11-01', end) {
  const data = emptyData();
  data.members.m = { name: 'M' };
  data.habits.h = { member: 'm', name: 'H', freq, start, end };
  for (const d of days) data.checks[checkId('h', `2026-11-${String(d).padStart(2, '0')}`)] = {};
  return [data, { ...data.habits.h, id: 'h' }];
}
const pick = (s, ...k) => k.map(x => s[x]);

test('dagelijkse habit: een gemiste dag kost één dag', () => {
  const [d, h] = setup(7, [1, 2, 3, 4, 5, 6, 7, 8, 9]);
  assert.deepEqual(pick(habitScore(d, h, '2026-11', '2026-11-11'), 'hit', 'goal'), [9, 10]);
});
test('vandaag telt pas mee na afvinken', () => {
  const [d, h] = setup(7, [1, 2]);
  assert.equal(monthScore(d, 'm', '2026-11', '2026-11-03').pct, 100);
  assert.equal(monthScore(d, 'm', '2026-11', '2026-11-04').pct, 67);
  assert.equal(habitScore(d, h, '2026-11', '2026-11-02').goal, 2);
});
test('4x per week kan 100% zijn en nooit meer', () => {
  const [d] = setup(4, [1, 3, 5, 7]);
  assert.equal(monthScore(d, 'm', '2026-11', '2026-11-08').pct, 100);
  const [all] = setup(4, [1, 2, 3, 4, 5, 6, 7]);
  assert.equal(monthScore(all, 'm', '2026-11', '2026-11-08').pct, 100);
});
test('start en stop begrenzen wat meetelt', () => {
  const [d, h] = setup(7, [9, 10, 11, 12], '2026-11-10', '2026-11-13');
  assert.deepEqual(pick(habitScore(d, h, '2026-11', '2026-11-30'), 'hit', 'goal'), [3, 3]);
  assert.equal(monthScore(d, 'm', '2026-12', '2026-12-31').pct, null);
});
test('goals werken omhoog en omlaag', () => {
  assert.equal(goalShare({ from: 70, target: 100, current: 85 }), .5);
  assert.equal(goalShare({ from: 88, target: 80, current: 84 }), .5);
  assert.equal(goalShare({ target: null, done: true }), 1);
});
test('1RM', () => { assert.equal(oneRepMax({ kg: 100, reps: 1 }), 100); assert.equal(oneRepMax({ kg: 90, reps: 10 }), 120); });
test('vreemde back-up wordt geweigerd', () => {
  assert.throws(() => readBackup('{}'));
  const [data] = setup(7, [1]);
  assert.deepEqual(readBackup(JSON.stringify({ app: 'ritme', me: 'm', data })).data.checks, data.checks);
});
