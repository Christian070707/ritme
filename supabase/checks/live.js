// Dezelfde controles tegen het echte Supabase-project. Start met: npm run test:live
// Leest supabase/checks/live.config.json (staat in .gitignore):
//   { "url": "https://....supabase.co", "key": "publishable key", "code": "code van de groep Test", "domain": "maildomein van de accounts" }
// Maak eerst een aparte groep met de naam Test, zie supabase/beheer.sql. Daar staat ook hoe je opruimt.
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { scenario } from './scenario.js';

const { url, key, code, domain } = JSON.parse(await readFile(new URL('live.config.json', import.meta.url), 'utf8'));
const tag = Date.now().toString(36);

async function call(path, { method = 'GET', body, token, prefer } = {}) {
  const response = await fetch(url + path, {
    method, body: body && JSON.stringify(body),
    headers: { apikey: key, ...(token && { Authorization: `Bearer ${token}` }), 'Content-Type': 'application/json', ...(prefer && { Prefer: prefer }) },
  });
  const text = await response.text(), json = text ? JSON.parse(text) : null;
  // Een storing is geen weigering: anders zou een kapotte verbinding als geslaagde controle tellen.
  if (response.status >= 500 || response.status === 404 || response.status === 429) throw new Error(`${method} ${path}: ${response.status} ${text}`);
  return response.ok ? { rows: Array.isArray(json) ? json : [], json, error: null } : { rows: [], error: json?.message ?? json?.msg ?? text };
}
function user(id, token) {
  const rest = (path, method, body, prefer = 'return=representation') => call(`/rest/v1/${path}`, { method, body, token, prefer });
  const where = (column, value) => `${column}=eq.${encodeURIComponent(value)}`;
  return {
    id,
    list: table => rest(`${table}?select=*`),
    insert: (table, row) => rest(table, 'POST', row),
    upsert: (table, row, column) => rest(`${table}?on_conflict=${column}`, 'POST', row, 'return=representation,resolution=merge-duplicates'),
    update: (table, column, value, row) => rest(`${table}?${where(column, value)}`, 'PATCH', row),
    remove: (table, column, value) => rest(`${table}?${where(column, value)}`, 'DELETE'),
    rpc: (name, args) => rest(`rpc/${name}`, 'POST', args),
  };
}
async function account(name) {
  const { json, error } = await call('/auth/v1/signup', { method: 'POST', body: { email: `rlstest-${name}-${tag}@${domain}`, password: crypto.randomUUID() } });
  if (error) throw new Error(`Account maken mislukt: ${error}`);
  if (!json.access_token) throw new Error('Geen sessie gekregen. Staat "Confirm email" uit in Supabase?');
  return user(json.user.id, json.access_token);
}

const people = { sam: await account('sam'), daan: await account('daan'), buiten: await account('buiten'), anon: user(null) };
test('toegangsregels op het echte project', t => scenario({ ...people, code, tag }, (name, fn) => t.test(name, fn)));
