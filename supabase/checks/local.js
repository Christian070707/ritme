// Test schema.sql in een Postgres die in het geheugen draait. Nodig: npm install. Start met: npm run test:db
import test from 'node:test';
import assert from 'node:assert/strict';
import { account, code, db, service, user } from './db.js';
import { scenario, TABLES } from './scenario.js';


test('RLS staat aan op elke tabel', async () => {
  const { rows } = await db.query(`select relname, relrowsecurity from pg_class c join pg_namespace n on n.oid = relnamespace where nspname in ('public', 'private') and relkind = 'r'`);
  assert.deepEqual(rows.filter(r => !r.relrowsecurity), []);
  assert.deepEqual(rows.map(r => r.relname).sort(), [...TABLES, 'groups', 'push_subscriptions'].sort());
});
const people = { sam: await account(), daan: await account(), buiten: await account(), anon: user(null, 'anon') };
test('toegangsregels', t => scenario({ ...people, code, tag: 'x' }, (name, fn) => t.test(name, fn)));
test('meldingsadressen zijn alleen voor de server', async () => {
  const { sam, buiten, anon } = people, args = { p_endpoint: 'https://fcm.googleapis.com/fcm/send/abc', p_p256dh: 'p', p_auth: 'a' };
  const member = async () => (await service.list('push_subscriptions')).rows.map(r => r.member);
  assert.equal((await sam.rpc('save_subscription', args)).error, null);
  assert.equal((await sam.rpc('save_subscription', args)).error, null, 'nog eens doorgeven mag');
  assert.deepEqual(await member(), [sam.id]);
  for (const p of [sam, buiten, anon]) assert.match((await p.list('push_subscriptions')).error, /permission denied/);
  for (const p of [buiten, anon]) assert.ok((await p.rpc('save_subscription', args)).error);
  for (const bad of ['http://fcm.googleapis.com/x', 'https://evil.example/x', 'https://fcm.googleapis.com.evil.example/x', 'https://evil.example/.push.apple.com/', 'https://fcm.googleapis.com@evil.example/'])
    assert.ok((await sam.rpc('save_subscription', { ...args, p_endpoint: bad })).error, bad);
  await buiten.rpc('remove_subscription', { p_endpoint: args.p_endpoint });
  assert.deepEqual(await member(), [sam.id], 'een ander kan het niet weghalen');
  await sam.rpc('remove_subscription', { p_endpoint: args.p_endpoint });
  assert.deepEqual(await member(), []);
});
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
