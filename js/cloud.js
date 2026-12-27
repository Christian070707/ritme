// Opslag voor de groep. Zelfde vorm als localStore in store.js: data, me, set, remove, onChange.
// Alles gaat eerst naar een kopie op het toestel en daarna naar Supabase. Wat nog verstuurd moet worden staat in `queue`,
// dus afvinken werkt ook zonder internet.
import { today } from './dates.js';
import { checkId } from './score.js';
import { emptyData, TABLES } from './store.js';

// Welke velden naar de database gaan. De doelen voor gewicht en voeding staan daar in een eigen, afgeschermde tabel,
// maar horen in de app bij het lid.
const COLUMNS = {
  members: ['name', 'color', 'share'],
  body_goals: ['goalWeight', 'kcalGoal', 'proteinGoal'],
  habits: ['member', 'name', 'freq', 'start', 'end', 'at'],
  checks: ['member', 'habit', 'day'],
  goals: ['member', 'title', 'target', 'unit', 'from', 'current', 'due', 'done', 'at'],
  lifts: ['member', 'exercise', 'kg', 'reps', 'date', 'at'],
  weights: ['member', 'kg', 'date', 'at'],
  food: ['member', 'name', 'kcal', 'protein', 'date', 'at'],
  workouts: ['member', 'sport', 'minutes', 'km', 'date', 'at'],
  pushes: ['from', 'to', 'text', 'at'],
};
const ORDER = Object.keys(COLUMNS); // habits voor checks, want een vinkje verwijst naar een habit
const keyOf = table => table === 'body_goals' ? 'member' : 'id';
const pick = (row, columns) => Object.fromEntries(columns.filter(c => row?.[c] !== undefined).map(c => [c, row[c]]));
const rowsOf = (table, me) => Object.entries(table).filter(([, row]) => row.member === me);

/** Gebruikersnaam zoals hij wordt opgeslagen, of null als hij niet mag. */
export const username = text => { const name = text.trim().toLowerCase(); return /^[a-z0-9][a-z0-9_-]{2,23}$/.test(name) ? name : null; };

/**
 * Zet eigen gegevens uit een back-up of van dit toestel om voor account `me`.
 * Wat al in `data` staat blijft zoals het is, dus twee keer overnemen geeft geen dubbele rijen.
 * Een habit met dezelfde naam en hetzelfde aantal keer per week wordt samengevoegd.
 */
export function convert(backup, me, data) {
  const out = emptyData(), old = backup.me, habitIds = {};
  const add = (table, id, row) => { if (!data[table][id]) out[table][id] = { ...row, member: me }; };
  const current = rowsOf(data.habits, me);
  for (const [id, habit] of rowsOf(backup.data.habits, old)) {
    const twin = data.habits[id] || habit.end ? null
      : current.find(([, h]) => !h.end && h.freq === habit.freq && h.name.trim().toLowerCase() === habit.name.trim().toLowerCase());
    habitIds[id] = twin ? twin[0] : id;
    if (!twin) add('habits', id, habit);
    else if (habit.start < (out.habits[twin[0]] ?? twin[1]).start) out.habits[twin[0]] = { ...twin[1], start: habit.start };
  }
  for (const { habit, day } of Object.values(backup.data.checks))
    if (habitIds[habit] && day) add('checks', checkId(habitIds[habit], day), { habit: habitIds[habit], day });
  for (const table of ['goals', 'lifts', 'food', 'workouts']) for (const [id, row] of rowsOf(backup.data[table], old)) add(table, id, row);
  for (const [id, row] of rowsOf(backup.data.weights, old)) {
    const rest = id.startsWith(old + '_') ? id.slice(old.length + 1) : id; // het id begint met je lid-id
    add('weights', `${me}_${rest}`, row);
  }
  const goals = pick(backup.data.members[old], COLUMNS.body_goals);
  for (const key of Object.keys(goals)) if (goals[key] == null || data.members[me]?.[key] != null) delete goals[key];
  if (Object.keys(goals).length) out.members[me] = goals;
  return out;
}

export function cloudStore(remote, { storage = localStorage, key = 'ritme-cloud', retryAfter = 30_000 } = {}) {
  const listeners = [], problems = [], blank = () => ({ me: null, data: emptyData(), queue: {}, imported: false, ready: false });
  const emit = () => listeners.forEach(f => f());
  const load = () => {
    try { const s = JSON.parse(storage.getItem(key)); if (s?.data) return { ...blank(), ...s, data: { ...emptyData(), ...s.data } }; } catch { /* leeg of kapot */ }
    return blank();
  };
  let version = Date.now(), running = null, wantPull = false, timer = null, live = null;

  const store = {
    kind: 'cloud', signedOut: false, ...load(),
    onChange: f => listeners.push(f),
    /** Wordt aangeroepen als de database een wijziging echt weigert. */
    onProblem: f => problems.push(f),
    set(table, id, row) {
      const mine = TABLES.includes(table) && !['members', 'pushes'].includes(table) ? { member: store.me } : {};
      store.data[table][id] = { ...mine, ...store.data[table][id], ...row };
      mark(table, id, row);
      return done();
    },
    remove(table, id) {
      delete store.data[table][id];
      mark(table, id);
      if (table === 'habits') for (const [check, { habit }] of Object.entries(store.data.checks)) if (habit === id) { delete store.data.checks[check]; delete store.queue[`checks/${check}`]; }
      return done();
    },
    save() {
      let ok = true;
      const { me, data, queue, imported, ready } = store;
      try { storage.setItem(key, JSON.stringify({ me, data, queue, imported, ready })); } catch { ok = false; }
      emit();
      return ok;
    },
    get waiting() { return Object.keys(store.queue).length; },
    /** Welk scherm nodig is voordat je de app kunt gebruiken, of null. */
    get gate() {
      if (!store.me || store.signedOut) return 'login';
      const own = store.data.members[store.me];
      return own && !own.leftAt ? null : store.ready ? 'group' : 'loading';
    },
    async login(name, password, isNew) {
      const id = await remote[isNew ? 'signUp' : 'signIn'](name, password);
      if (!id) throw Object.assign(new Error('Geen sessie'), { code: 'no_session' });
      welcome(id);
      await store.sync(true);
    },
    async join(code, name) { await remote.rpc('join_group', { p_code: code, p_name: name }); store.ready = false; await store.sync(true); listen(); },
    /** Geeft false als er nog wijzigingen wachten: uitloggen zou die weggooien. */
    async logout() {
      if (store.waiting) await store.sync();
      if (store.waiting) return false;
      remote.stop(); live = null;
      await remote.signOut();
      Object.assign(store, blank());
      storage.removeItem(key);
      emit();
      return true;
    },
    rpc: (name, args) => remote.rpc(name, args),
    setPassword: password => remote.setPassword(password),
    /** Neemt gegevens over uit een back-up of van dit toestel. Geeft het aantal nieuwe rijen terug. */
    adopt(backup) {
      const extra = convert(backup, store.me, store.data);
      let count = 0;
      for (const table of TABLES) for (const [id, row] of Object.entries(extra[table])) {
        store.data[table][id] = { ...store.data[table][id], ...row }; mark(table, id, row); count++;
      }
      store.imported = true;
      done();
      return count;
    },
    skipImport() { store.imported = true; store.save(); },
    /** Alleen je eigen gegevens: die van je vrienden horen niet in jouw bestand. */
    backup() {
      const { me } = store, data = emptyData();
      for (const table of TABLES) for (const [id, row] of Object.entries(store.data[table]))
        if (table === 'members' ? id === me : (row.member ?? row.from) === me) data[table][id] = row;
      return JSON.stringify({ app: 'ritme', version: 1, me, data });
    },
    /** Verstuurt wat wacht, en haalt met pull ook alles opnieuw op. Er loopt er altijd maar één tegelijk. */
    sync(pullToo = false) {
      wantPull ||= pullToo;
      return running ??= (async () => {
        await null; // zonder dit is een lege ronde al klaar voordat `running` gevuld is, en blijft hij eeuwig bezet
        try {
          while (store.me && !store.signedOut && (wantPull || store.waiting)) {
            const again = wantPull; wantPull = false;
            try { await flush(); if (again) await pull(); } catch (e) { wantPull ||= again; throw e; }
          }
          clearTimeout(timer); timer = null;
        } catch (e) {
          if (!e.retry) console.error(e); // geen storing maar een fout, zichtbaar maken voor wie zoekt
          // Een weigering bij het ophalen lost zich ook niet vanzelf op, maar opnieuw proberen kan geen kwaad.
          clearTimeout(timer); timer = setTimeout(() => store.sync(), retryAfter); timer.unref?.();
        } finally { running = null; }
      })();
    },
    start() {
      remote.onUser(id => {
        if (!id) { if (store.me && !store.signedOut) { store.signedOut = true; remote.stop(); live = null; } emit(); return; }
        if (id !== live) { welcome(id); store.sync(true); }
      });
      if (typeof document === 'undefined') return;
      addEventListener('online', () => store.sync(true));
      document.addEventListener('visibilitychange', () => { if (!document.hidden) store.sync(true); });
      addEventListener('storage', e => { if (e.key === key) { Object.assign(store, load()); emit(); } }); // tweede tabblad
    },
  };

  const done = () => { const ok = store.save(); store.sync(); return ok; };
  /** Onthoudt dát een rij gewijzigd is, niet wat er veranderde: verstuurd wordt altijd de laatste stand. */
  function mark(table, id, row) {
    if (table !== 'members') { store.queue[`${table}/${id}`] = ++version; return; }
    for (const part of ['members', 'body_goals']) if (COLUMNS[part].some(c => row && c in row)) store.queue[`${part}/${id}`] = ++version;
  }
  function welcome(id) {
    if (store.me !== id) { Object.assign(store, blank(), { me: id }); }
    store.signedOut = false;
    store.save();
    listen();
  }
  function listen() { live = store.me; remote.listen(receive, () => store.sync(true)); }

  const local = (table, id) => store.data[table === 'body_goals' ? 'members' : table][id];
  function outgoing(table, id) {
    const row = pick(local(table, id), COLUMNS[table]);
    if (row.due === '') row.due = null;
    return { ...row, [keyOf(table)]: id };
  }
  async function send(table, ids) {
    const versions = ids.map(id => store.queue[`${table}/${id}`]);
    const present = ids.filter(id => local(table, id)), gone = ids.filter(id => !local(table, id));
    try {
      if (table === 'members') for (const id of present) await remote.update(table, id, pick(local(table, id), COLUMNS.members));
      else {
        if (gone.length && table !== 'body_goals') await remote.remove(table, gone);
        if (present.length) await remote.upsert(table, present.map(id => outgoing(table, id)), keyOf(table), table === 'pushes');
      }
    } catch (e) {
      if (e.retry !== false) throw e;
      if (ids.length > 1) { for (const id of ids) await send(table, [id]); return; } // zoek de ene foute rij
      wantPull = true; // haal terug wat er wél in de database staat
      problems.forEach(f => f(table, e));
    }
    // Is een rij tijdens het versturen opnieuw gewijzigd, dan blijft hij staan voor de volgende ronde.
    ids.forEach((id, i) => { if (store.queue[`${table}/${id}`] === versions[i]) delete store.queue[`${table}/${id}`]; });
  }
  async function flush() {
    if (!store.waiting) return;
    for (const table of ORDER) {
      const ids = Object.keys(store.queue).filter(k => k.startsWith(table + '/')).map(k => k.slice(table.length + 1));
      for (let i = 0; i < ids.length; i += 100) await send(table, ids.slice(i, i + 100));
    }
    store.save();
  }

  let received = null; // rijen die live binnenkwamen tijdens het ophalen: die zijn nieuwer
  async function pull() {
    const { me } = store;
    received = new Set();
    const day = today(), [totals, ...lists] = await Promise.all([remote.rpc('food_totals', { p_day: day }), ...ORDER.map(table => remote.list(table, keyOf(table)))]);
    if (store.me !== me) return;
    const fresh = emptyData();
    ORDER.forEach((table, i) => { if (table !== 'body_goals') for (const { id, ...row } of lists[i]) fresh[table][id] = row; });
    for (const { member, ...row } of lists[ORDER.indexOf('body_goals')]) if (fresh.members[member]) Object.assign(fresh.members[member], row);
    // Van vrienden komt alleen het dagtotaal binnen, niet wat ze aten.
    for (const { member, kcal } of totals) if (member !== me && fresh.members[member]) fresh.members[member].eaten = { day, kcal };
    for (const entry of new Set([...Object.keys(store.queue), ...received])) {
      const at = entry.indexOf('/'), table = entry.slice(0, at), id = entry.slice(at + 1), row = local(table, id);
      if (table === 'members' || table === 'body_goals') { if (fresh.members[id]) Object.assign(fresh.members[id], pick(row, COLUMNS[table])); }
      else if (row) fresh[table][id] = row; else delete fresh[table][id];
    }
    received = null;
    store.data = fresh; store.ready = true;
    store.save();
  }

  function receive(table, row, oldId) {
    const id = row?.id ?? oldId, entry = `${table}/${id}`;
    if (!TABLES.includes(table) || !id || entry in store.queue) return; // jouw nieuwere wijziging gaat voor
    received?.add(entry);
    const before = store.data[table][id];
    if (row) { const { id: _, ...rest } = row; store.data[table][id] = table === 'members' ? { ...before, ...rest } : rest; } else delete store.data[table][id];
    // Zet iemand delen aan of uit, of vertrekt iemand, dan verandert wat je mag zien.
    if (table === 'members' && (!row || !before || before.share !== row.share || !before.leftAt !== !row.leftAt)) store.sync(true);
    store.save();
  }
  return store;
}
