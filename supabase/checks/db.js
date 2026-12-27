// Een lege Postgres in het geheugen met schema.sql erin, voor local.js en sync.js.
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';

export const db = new PGlite();
const file = name => readFile(new URL(name, import.meta.url), 'utf8');
// Het minimum dat Supabase zelf al klaarzet, inclusief de ruime standaardrechten.
await db.exec(`
  create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
  create schema auth; create table auth.users (id uuid primary key default gen_random_uuid());
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema auth, public to anon, authenticated; grant execute on function auth.uid() to anon, authenticated;
  alter default privileges in schema public grant all on tables to anon, authenticated;
  alter default privileges in schema public grant all on functions to anon, authenticated;
  create publication supabase_realtime;`);
await db.exec(await file('../schema.sql'));

export const code = 'testcode0123456789ab';
await db.query('insert into private.groups (name, code) values ($1, $2)', ['Test', code]);

const q = name => `"${name.replaceAll('"', '""')}"`;
export function user(id, role = 'authenticated') {
  const run = async (sql, values = []) => {
    try {
      const rows = await db.transaction(async tx => {
        await tx.query(`select set_config('request.jwt.claim.sub', $1, true)`, [id ?? '']);
        await tx.exec(`set local role ${role}`);
        // Als JSON, net als de API van Supabase: datums als tekst en getallen als getal.
        return (await tx.query(sql, values)).rows.map(r => r.row);
      });
      return { rows, error: null };
    } catch (e) { return { rows: [], error: e.message }; }
  };
  const insert = (table, row, end = '') => {
    const keys = Object.keys(row);
    return run(`insert into public.${q(table)} as t (${keys.map(q)}) values (${keys.map((_, i) => `$${i + 1}`)}) ${end} returning to_jsonb(t) as row`, Object.values(row));
  };
  return {
    id, insert,
    list: table => run(`select to_jsonb(t) as row from public.${q(table)} t`),
    upsert: (table, row, key) => insert(table, row, `on conflict (${q(key)}) do update set ${Object.keys(row).map(k => `${q(k)} = excluded.${q(k)}`)}`),
    addNew: (table, row, key) => insert(table, row, `on conflict (${q(key)}) do nothing`),
    update: (table, key, value, row) => run(`update public.${q(table)} t set ${Object.keys(row).map((k, i) => `${q(k)} = $${i + 2}`)} where ${q(key)} = $1 returning to_jsonb(t) as row`, [value, ...Object.values(row)]),
    remove: (table, key, value) => run(`delete from public.${q(table)} t where ${q(key)} = $1 returning to_jsonb(t) as row`, [value]),
    rpc: (name, args) => run(`select to_jsonb(r) as row from public.${q(name)}(${Object.keys(args).map((k, i) => `${q(k)} => $${i + 1}`)}) r`, Object.values(args)),
  };
}
export const service = user(null, 'service_role');
export const account = async () => user((await db.query('insert into auth.users default values returning id')).rows[0].id);
