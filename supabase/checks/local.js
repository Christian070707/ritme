// Test schema.sql in een Postgres die in het geheugen draait. Nodig: npm install. Start met: npm run test:db
import test from 'node:test';
import assert from 'node:assert/strict';
import { account, code, db, user } from './db.js';
import { scenario, TABLES } from './scenario.js';


test('RLS staat aan op elke tabel', async () => {
  const { rows } = await db.query(`select relname, relrowsecurity from pg_class c join pg_namespace n on n.oid = relnamespace where nspname in ('public', 'private') and relkind = 'r'`);
  assert.deepEqual(rows.filter(r => !r.relrowsecurity), []);
  assert.deepEqual(rows.map(r => r.relname).sort(), [...TABLES, 'groups'].sort());
});
const people = { sam: await account(), daan: await account(), buiten: await account(), anon: user(null, 'anon') };
test('toegangsregels', t => scenario({ ...people, code, tag: 'x' }, (name, fn) => t.test(name, fn)));
test('de groepscode is niet te lezen en een tweede groep blijft gescheiden', async () => {
  for (const p of Object.values(people)) {
    try { await db.transaction(async tx => { await tx.query(`select set_config('request.jwt.claim.sub', $1, true)`, [p.id ?? '']); await tx.exec('set local role authenticated'); await tx.query('select code from private.groups'); }); assert.fail('code gelezen'); }
    catch (e) { assert.match(e.message, /permission denied/); }
  }
  await db.query('insert into private.groups (name, code) values ($1, $2)', ['Ander', 'anderecode0123456789']);
  const { buiten, sam } = people;
  assert.equal((await buiten.rpc('join_group', { p_code: 'anderecode0123456789', p_name: 'Buiten' })).error, null);
  assert.deepEqual((await buiten.list('members')).rows.map(m => m.id), [buiten.id]);
  assert.ok(!(await sam.list('members')).rows.some(m => m.id === buiten.id));
  assert.match((await buiten.rpc('join_group', { p_code: code, p_name: 'Buiten' })).error, /andere groep/);
});
