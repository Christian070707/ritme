// Test js/cloud.js tegen schema.sql: twee toestellen, zonder internet, geweigerde wijzigingen en overnemen.
import test from 'node:test';
import assert from 'node:assert/strict';
import { cloudStore } from '../../js/cloud.js';
import { today } from '../../js/dates.js';
import { demoData } from '../../js/demo.js';
import { account, code, user } from './db.js';

/** Doet wat js/remote.js doet, maar dan met de database in het geheugen. */
function device(person) {
  let online = true, change = null, listening = null;
  const run = async request => {
    if (!online) throw Object.assign(new Error('offline'), { retry: true });
    const { rows, error } = await request();
    if (error) throw Object.assign(new Error(error), { retry: false });
    return rows;
  };
  const remote = {
    calls: 0,
    signIn: async () => person.id, signUp: async () => person.id, signOut: async () => {}, onUser: tell => tell(person.id),
    list: (table, key) => run(() => person.list(table)).then(async rows => { await listening?.(table); return rows; }),
    upsert: (table, rows, key, ignore) => { remote.calls++; return run(async () => { // alles of niets, net als één verzoek
      for (const row of rows) { const r = await person[ignore ? 'addNew' : 'upsert'](table, row, key); if (r.error) return r; } return { rows: [] }; }); },
    update: (table, id, row) => run(() => person.update(table, 'id', id, row)),
    remove: (table, ids) => run(async () => { for (const id of ids) await person.remove(table, 'id', id); return { rows: [] }; }),
    rpc: (name, args) => run(() => person.rpc(name, args)),
    listen(f) { change = f; }, stop() {},
  };
  const memory = {}, storage = { getItem: k => memory[k] ?? null, setItem: (k, v) => { memory[k] = v; }, removeItem: k => { delete memory[k]; } };
  const open = () => cloudStore(remote, { storage, retryAfter: 1e6 });
  return { open, remote, net: v => { online = v; }, live: (...a) => change(...a), duringPull: f => { listening = f; } };
}
const settle = async store => { for (let i = 0; i < 5; i++) await store.sync(); };
const [sam, daan] = [await account(), await account()];
const phone = device(sam), laptop = device(sam), other = device(daan);
let a = phone.open(), b = laptop.open(), d = other.open();
const DAY = '2026-12-01';

test('inloggen, code en lid worden', async () => {
  assert.equal(a.gate, 'login');
  await a.login('sam', 'x', true);
  assert.equal(a.gate, 'group');
  await assert.rejects(a.join('fout', 'Sam'), /klopt niet/);
  await a.join(code, 'Sam'); await b.login('sam', 'x'); await d.login('daan', 'x', true); await d.join(code, 'Daan');
  assert.deepEqual([a.gate, b.gate, d.gate], [null, null, null]);
});
test('opslaan zoals de app het doet, in twee stappen', async () => {
  a.set('habits', 'h1', { name: 'Lezen', freq: 7, start: DAY }); a.set('habits', 'h1', { member: a.me, at: 5 });
  a.set('checks', `h1_${DAY}`, { habit: 'h1', day: DAY });
  a.set('goals', 'boeken', { title: 'Boeken', target: null, unit: '', from: 0, current: 0, due: '', done: false });
  await settle(a); await b.sync(true);
  assert.equal(a.waiting, 0);
  assert.deepEqual([b.data.habits.h1.at, b.data.checks[`h1_${DAY}`].day, b.data.goals.boeken.due], [5, DAY, null]);
});
test('zonder internet afvinken, app sluiten en later versturen', async () => {
  phone.net(false);
  a.set('checks', 'h1_2026-12-02', { habit: 'h1', day: '2026-12-02' }); a.remove('checks', `h1_${DAY}`);
  await settle(a);
  assert.equal(a.waiting, 2);
  a = phone.open(); a.start(); // zoals de app opnieuw opent
  assert.equal(a.gate, null); assert.ok(a.data.checks['h1_2026-12-02']);
  phone.net(true); await a.sync(true); await b.sync(true);
  assert.equal(a.waiting, 0);
  assert.deepEqual(Object.keys(b.data.checks), ['h1_2026-12-02']);
});
test('gewichtsdoelen gaan apart en zijn pas zichtbaar na delen', async () => {
  a.set('members', a.me, { goalWeight: 75 }); a.set('weights', `${a.me}_${DAY}`, { kg: 78.4, date: DAY }); a.set('food', 'kwark', { name: 'Kwark', kcal: 200, protein: 30, date: today() }); a.set('food', 'brood', { name: 'Brood', kcal: 300, protein: 9, date: today() });
  await settle(a); await d.sync(true);
  assert.equal(d.data.members[a.me].goalWeight, undefined); assert.deepEqual(d.data.weights, {});
  a.set('members', a.me, { name: 'Sam', share: true }); await settle(a); await d.sync(true);
  assert.equal(d.data.members[a.me].goalWeight, 75); assert.equal(Object.keys(d.data.weights).length, 1);
  assert.deepEqual(d.data.members[a.me].eaten, { day: today(), kcal: 500 }); assert.deepEqual(d.data.food, {}); assert.equal(a.data.members[a.me].eaten, undefined);
  a.set('members', a.me, { share: false }); await settle(a); await d.sync(true); assert.equal(d.data.members[a.me].eaten, undefined);
  assert.equal(d.data.members[a.me].goalWeight, undefined); assert.deepEqual(d.data.weights, {});
});
test('een geweigerde wijziging wordt gemeld en teruggedraaid, de rest gaat door', async () => {
  const seen = []; a.onProblem(t => seen.push(t));
  a.set('lifts', 'l1', { exercise: 'Squat', kg: 100, reps: 5, date: DAY }); a.set('lifts', 'l2', { exercise: 'Squat', kg: -1, reps: 5, date: DAY });
  await settle(a);
  assert.deepEqual(seen, ['lifts']); assert.equal(a.waiting, 0);
  assert.deepEqual(Object.keys(a.data.lifts), ['l1']);
});
test('wijzigen tijdens het ophalen gaat niet verloren', async () => {
  let once = true;
  phone.duringPull(async table => { if (once && table === 'habits') { once = false; a.set('habits', 'h1', { name: 'Lezen, 20 min' }); phone.live('lifts', { id: 'l9', member: daan.id, exercise: 'Squat', kg: 1, reps: 1, date: DAY }); } });
  await a.sync(true); phone.duringPull(null);
  assert.equal(a.data.habits.h1.name, 'Lezen, 20 min');
  await b.sync(true); assert.equal(b.data.habits.h1.name, 'Lezen, 20 min');
});
test('een push komt aan, ook als hij twee keer verstuurd wordt', async () => {
  const push = { from: a.me, to: d.me, text: 'De gym wacht', at: 1 };
  a.set('pushes', 'p1', push); await settle(a); a.set('pushes', 'p1', push); await settle(a); await d.sync(true);
  assert.equal(a.waiting, 0); assert.deepEqual(d.data.pushes, { p1: push });
});
test('live wijzigingen van een vriend komen binnen', () => {
  phone.live('goals', { id: 'g9', member: daan.id, title: 'X' }); assert.equal(a.data.goals.g9.title, 'X');
  phone.live('goals', null, 'g9'); assert.ok(!a.data.goals.g9);
});
test('alles overnemen uit een back-up, twee keer, en weer een back-up maken', async () => {
  const { data } = demoData(), size = o => Object.keys(o).length, mine = t => Object.values(data[t]).filter(r => r.member === 'p0').length;
  assert.ok(d.adopt({ me: 'p0', data }) > 50); await settle(d); await d.sync(true);
  assert.equal(d.waiting, 0);
  for (const t of ['habits', 'goals', 'weights', 'food', 'workouts']) assert.equal(Object.values(d.data[t]).filter(r => r.member === d.me).length, mine(t), t);
  const own = Object.values(data.checks).filter(c => c.habit.startsWith('p0')).length;
  assert.equal(Object.values(d.data.checks).filter(r => r.member === d.me).length, own);
  assert.equal(d.adopt({ me: 'p0', data }), 0);
  const copy = JSON.parse(d.backup());
  assert.equal(size(copy.data.checks), own); assert.deepEqual(Object.keys(copy.data.members), [d.me]);
});
test('uitloggen kan niet met wachtende wijzigingen', async () => {
  phone.net(false); a.set('habits', 'h1', { name: 'Offline' });
  assert.equal(await a.logout(), false); assert.equal(a.gate, null);
  phone.net(true); assert.equal(await a.logout(), true); assert.equal(a.gate, 'login');
  await b.sync(true); assert.equal(b.data.habits.h1.name, 'Offline');
});
