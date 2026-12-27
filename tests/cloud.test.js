import test from 'node:test';
import assert from 'node:assert/strict';
import { convert, username } from '../js/cloud.js';
import { emptyData } from '../js/store.js';

function old() {
  const data = emptyData();
  data.members.oud = { name: 'Sam', share: true, goalWeight: 75, kcalGoal: null };
  data.habits.a = { member: 'oud', name: 'Lezen', freq: 7, start: '2026-11-01' };
  data.habits.b = { member: 'oud', name: 'Gym', freq: 4, start: '2026-11-01', end: '2026-12-01' };
  data.checks['a_2026-11-02'] = { habit: 'a', day: '2026-11-02' };
  data.checks['weg_2026-11-02'] = { habit: 'weg', day: '2026-11-02' }; // habit is verwijderd
  data.weights['oud_2026-11-02'] = { member: 'oud', kg: 78, date: '2026-11-02' };
  data.lifts.l = { member: 'oud', exercise: 'Squat', kg: 100, reps: 1, date: '2026-11-02' };
  data.lifts.x = { member: 'ander', exercise: 'Squat', kg: 100, reps: 1, date: '2026-11-02' };
  return { me: 'oud', data };
}
const merge = (data, extra) => { for (const t in extra) for (const id in extra[t]) data[t][id] = { ...data[t][id], ...extra[t][id] }; };
const count = d => Object.values(d).reduce((n, t) => n + Object.keys(t).length, 0);

test('overnemen zet alles op je account en laat gegevens van anderen liggen', () => {
  const out = convert(old(), 'ik', emptyData());
  assert.deepEqual(Object.keys(out.checks), ['a_2026-11-02']);
  assert.deepEqual(Object.keys(out.weights), ['ik_2026-11-02']);
  assert.deepEqual(Object.keys(out.lifts), ['l']);
  assert.ok(['habits', 'checks', 'weights', 'lifts'].every(t => Object.values(out[t]).every(r => r.member === 'ik')));
  assert.deepEqual(out.members, { ik: { goalWeight: 75 } }, 'delen gaat niet vanzelf aan');
});
test('twee keer overnemen voegt niets toe', () => {
  const data = emptyData(); data.members.ik = { name: 'Sam' };
  merge(data, convert(old(), 'ik', data));
  assert.equal(count(convert(old(), 'ik', data)), 0);
});
test('dezelfde habit wordt samengevoegd, met de vroegste begindatum', () => {
  const data = emptyData();
  data.habits.nieuw = { member: 'ik', name: 'lezen', freq: 7, start: '2026-12-20' };
  const out = convert(old(), 'ik', data);
  assert.deepEqual(Object.keys(out.habits).sort(), ['b', 'nieuw']);
  assert.equal(out.habits.nieuw.start, '2026-11-01');
  assert.deepEqual(Object.keys(out.checks), ['nieuw_2026-11-02']);
});
test('gebruikersnamen', () => {
  assert.equal(username(' Sam_07 '), 'sam_07');
  for (const bad of ['ab', 'a b c', 'sam@x', '-sam', 'x'.repeat(25)]) assert.equal(username(bad), null);
});
