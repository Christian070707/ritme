// Wat mag wel en wat mag niet. Draait zowel lokaal (local.js) als tegen het echte project (live.js).
// Sam en Daan zitten samen in de groep, Buiten is wel ingelogd maar heeft geen groepscode, anon is niet ingelogd.
import assert from 'node:assert/strict';

const DAY = '2026-12-01';
export const TABLES = ['members', 'habits', 'checks', 'goals', 'lifts', 'workouts', 'weights', 'food', 'body_goals', 'pushes'];
const PRIVATE = ['weights', 'food', 'body_goals'];
const OWNED = TABLES.filter(t => !['members', 'pushes'].includes(t));

/** Eén rij per tabel. `tag` houdt de id's uniek. */
const sample = (table, member, tag) => ({
  habits: { id: `h${tag}`, member, name: 'Lezen', freq: 7, start: DAY, at: 1 },
  checks: { id: `h${tag}_${DAY}`, member, habit: `h${tag}`, day: DAY },
  goals: { id: `g${tag}`, member, title: 'Boeken', target: 12, unit: 'boeken', from: 0, current: 3, due: null, done: false },
  lifts: { id: `l${tag}`, member, exercise: 'Squat', kg: 82.5, reps: 5, date: DAY },
  workouts: { id: `w${tag}`, member, sport: 'Hardlopen', minutes: 30, km: 5.5, date: DAY },
  weights: { id: `${member}_${tag}`, member, kg: 78.4, date: DAY },
  food: { id: `f${tag}`, member, name: 'Kwark', kcal: 210, protein: 30, date: DAY },
  body_goals: { member, goalWeight: 75, kcalGoal: 2600, proteinGoal: 150 },
})[table];
const CHANGE = { habits: { name: 'Gewijzigd' }, checks: { day: '2026-12-02' }, goals: { current: 99 }, lifts: { kg: 999 }, workouts: { km: 999 }, weights: { kg: 99 }, food: { kcal: 9999 }, body_goals: { goalWeight: 99 } };
const keyOf = table => table === 'body_goals' ? 'member' : 'id';

/** check(naam, functie) voert één controle uit. Elke gebruiker heeft id, list, insert, upsert, update, remove en rpc. */
export async function scenario({ sam, daan, buiten, anon, code, tag }, check) {
  const allowed = async (promise, what) => { const r = await promise; assert.equal(r.error, null, `${what}: ${r.error}`); return r.rows; };
  // Geweigerd is een foutmelding, of nul geraakte rijen: RLS verbergt rijen die je niet mag wijzigen.
  const denied = async (promise, what) => { const r = await promise; assert.ok(r.error || r.rows.length === 0, `${what} had geweigerd moeten worden`); };
  const refused = async (promise, what) => assert.ok((await promise).error, `${what} had een fout moeten geven`);
  const list = async (user, table) => allowed(user.list(table), `${table} lezen`);
  const find = async (user, table, member) => (await list(user, table)).filter(r => r.member === member);
  const totals = user => allowed(user.rpc('food_totals', { p_day: DAY }), 'dagtotaal');
  const own = Object.fromEntries(OWNED.map(t => [t, sample(t, sam.id, `sam${tag}`)]));

  await check('verkeerde groepscode wordt geweigerd', () => refused(sam.rpc('join_group', { p_code: 'verkeerd', p_name: 'Sam' }), 'verkeerde code'));
  await check('niet ingelogd kan geen lid worden', () => refused(anon.rpc('join_group', { p_code: code, p_name: 'Anon' }), 'anon met code'));
  await check('zonder groep kun je niets toevoegen', async () => {
    for (const t of OWNED) await refused(sam.insert(t, own[t]), `${t} zonder groep`);
    await refused(sam.insert('members', { id: sam.id, name: 'Sam' }), 'members direct');
  });
  await check('met de juiste code word je lid', async () => {
    await allowed(sam.rpc('join_group', { p_code: ` ${code.toUpperCase()} `, p_name: 'Sam' }), 'Sam wordt lid');
    await allowed(daan.rpc('join_group', { p_code: code, p_name: 'Daan' }), 'Daan wordt lid');
    const names = (await list(sam, 'members')).filter(m => [sam.id, daan.id].includes(m.id)).map(m => m.name).sort();
    assert.deepEqual(names, ['Daan', 'Sam']);
    assert.equal((await list(sam, 'members')).find(m => m.id === sam.id).share, false, 'delen staat standaard uit');
  });
  await check('je beheert je eigen rijen, en opnieuw versturen geeft geen dubbele', async () => {
    for (const t of OWNED) {
      await allowed(sam.insert(t, own[t]), `${t} toevoegen`);
      await allowed(sam.upsert(t, own[t], keyOf(t)), `${t} nog eens`);
      const found = await find(sam, t, sam.id);
      assert.equal(found.length, 1, t);
      for (const [k, v] of Object.entries(own[t])) assert.deepEqual(found[0][k], v, `${t}.${k}`);
    }
  });
  await check('de groep leest gewone gegevens', async () => {
    for (const t of OWNED.filter(t => !PRIVATE.includes(t))) assert.equal((await find(daan, t, sam.id)).length, 1, t);
  });
  await check('gewicht, voeding en doelen zijn privé zolang share uitstaat', async () => {
    for (const t of PRIVATE) assert.equal((await find(daan, t, sam.id)).length, 0, t);
  });
  await check('je kunt share van een ander niet aanzetten', async () => {
    await denied(daan.update('members', 'id', sam.id, { share: true }), 'share van Sam');
    assert.equal((await list(sam, 'members')).find(m => m.id === sam.id).share, false);
  });
  await check('met share aan leest de groep gewicht, doelen en dagtotaal, daarna uit is weer dicht', async () => {
    assert.equal((await allowed(sam.update('members', 'id', sam.id, { share: true }), 'share aan')).length, 1);
    for (const t of PRIVATE) assert.equal((await find(daan, t, sam.id)).length, t === 'food' ? 0 : 1, t); // maaltijden blijven altijd privé
    for (const t of PRIVATE) assert.equal((await list(buiten, t)).length, 0, `buiten: ${t}`);
    assert.deepEqual((await totals(daan)).filter(r => r.member === sam.id), [{ member: sam.id, kcal: 210 }]);
    assert.deepEqual(await totals(buiten), []);
    await refused(anon.rpc('food_totals', { p_day: DAY }), 'dagtotaal voor anon');
    await allowed(sam.update('members', 'id', sam.id, { share: false }), 'share uit');
    for (const t of PRIVATE) assert.equal((await find(daan, t, sam.id)).length, 0, t);
    assert.ok(!(await totals(daan)).some(r => r.member === sam.id), 'dagtotaal weer dicht');
  });
  await check('andermans rijen wijzigen, overschrijven of verwijderen lukt niet', async () => {
    for (const user of [daan, buiten, anon]) for (const t of OWNED) {
      const key = keyOf(t), id = own[t][key];
      await denied(user.update(t, key, id, CHANGE[t]), `${t} wijzigen`);
      await denied(user.upsert(t, { ...own[t], ...(t === 'checks' ? {} : CHANGE[t]) }, key), `${t} overschrijven`);
      await denied(user.remove(t, key, id), `${t} verwijderen`);
    }
    for (const t of OWNED) {
      const [row] = await find(sam, t, sam.id);
      for (const [k, v] of Object.entries(own[t])) assert.deepEqual(row?.[k], v, `${t}.${k} is veranderd`);
    }
  });
  await check('rijen op naam van een ander zetten lukt niet', async () => {
    for (const t of OWNED.filter(t => t !== 'body_goals')) await refused(daan.insert(t, sample(t, sam.id, `nep${tag}`)), `${t} voor Sam`);
    for (const t of OWNED.filter(t => t !== 'checks')) await refused(sam.update(t, keyOf(t), own[t][keyOf(t)], { member: daan.id }), `${t} weggeven`);
  });
  await check('andermans habit afvinken of gewicht-id bezetten lukt niet', async () => {
    await refused(daan.insert('checks', { id: `h${`sam${tag}`}_2026-12-02`, member: daan.id, habit: `hsam${tag}`, day: '2026-12-02' }), 'habit van Sam');
    await refused(daan.insert('weights', { id: `${sam.id}_bezet`, member: daan.id, kg: 80, date: DAY }), 'gewicht-id van Sam');
  });
  await check('je kunt jezelf niet in een andere groep zetten of je vertrek wissen', async () => {
    await refused(sam.update('members', 'id', sam.id, { group_id: sam.id }), 'group_id');
    await refused(sam.update('members', 'id', sam.id, { leftAt: null }), 'leftAt');
  });
  await check('ongeldige waarden worden geweigerd', async () => {
    await refused(sam.update('body_goals', 'member', sam.id, { kcalGoal: 1499 }), 'kcal-doel onder 1500');
    await refused(sam.insert('goals', { ...own.goals, id: '"><img src=x>' }), 'HTML in een id');
    await refused(sam.update('habits', 'id', own.habits.id, { freq: 8 }), '8× per week');
  });
  await check('pushes: alleen namens jezelf en binnen de groep', async () => {
    const push = { id: `p${tag}`, from: daan.id, to: sam.id, text: 'De gym wacht', at: 1 };
    await allowed(daan.insert('pushes', push), 'push');
    assert.ok((await list(sam, 'pushes')).some(p => p.id === push.id));
    await refused(daan.insert('pushes', { ...push, id: `p2${tag}`, from: sam.id, to: daan.id }), 'namens Sam');
    await refused(daan.insert('pushes', { ...push, id: `p3${tag}`, to: buiten.id }), 'naar buiten');
    await refused(buiten.insert('pushes', { ...push, id: `p4${tag}`, from: buiten.id }), 'van buiten');
    await denied(sam.update('pushes', 'id', push.id, { text: 'x' }), 'push aanpassen');
  });
  await check('buitenstaanders en niet-ingelogden zien niets', async () => {
    for (const t of TABLES) {
      assert.equal((await list(buiten, t)).length, 0, `buiten: ${t}`);
      await denied(anon.list(t), `anon: ${t}`);
    }
  });
  await check('een oud-lid blijft zichtbaar, maar ziet en doet niets meer', async () => {
    await allowed(daan.insert('habits', sample('habits', daan.id, `daan${tag}`)), 'habit van Daan');
    await allowed(daan.rpc('leave_group', {}), 'vertrekken');
    assert.equal((await find(sam, 'habits', daan.id)).length, 1);
    assert.ok((await list(sam, 'members')).find(m => m.id === daan.id).leftAt);
    assert.equal((await find(daan, 'habits', sam.id)).length, 0);
    assert.equal((await list(daan, 'pushes')).length, 0);
    await denied(daan.update('habits', 'id', `hdaan${tag}`, { name: 'x' }), 'wijzigen na vertrek');
    await refused(daan.insert('goals', sample('goals', daan.id, `daan${tag}`)), 'toevoegen na vertrek');
    await refused(sam.insert('pushes', { id: `p5${tag}`, from: sam.id, to: daan.id, text: 'Kom terug', at: 1 }), 'push naar oud-lid');
  });
  await check('je kunt je eigen rijen verwijderen, vinkjes gaan mee met de habit', async () => {
    for (const t of OWNED.filter(t => t !== 'checks')) assert.equal((await allowed(sam.remove(t, keyOf(t), own[t][keyOf(t)]), t)).length, 1, t);
    assert.equal((await find(sam, 'checks', sam.id)).length, 0);
  });
}
