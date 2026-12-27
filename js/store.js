// De enige plek die weet waar gegevens staan. De rest van de app gebruikt alleen:
//   data, me, set(tabel, id, rij), remove(tabel, id), onChange(functie)
// Een Supabase-versie hoeft later alleen dezelfde vorm te hebben.
export const TABLES = ['members', 'habits', 'checks', 'goals', 'lifts', 'weights', 'food', 'workouts', 'pushes'];
export const emptyData = () => Object.fromEntries(TABLES.map(t => [t, {}]));
export const newId = () => crypto.randomUUID?.() ?? Date.now().toString(36) + Math.random().toString(36).slice(2, 12);

/** Controleert een back-up. Geeft schone data terug of gooit een fout. */
export function readBackup(text) {
  const file = JSON.parse(text);
  if (file?.app !== 'ritme' || typeof file.data !== 'object' || !file.data?.members?.[file.me]) throw new Error('Geen Ritme-back-up');
  const data = emptyData();
  for (const table of TABLES)
    for (const [id, row] of Object.entries(file.data[table] ?? {}))
      if (/^[\w-]+$/.test(id) && row && typeof row === 'object') data[table][id] = row;
  return { me: file.me, data };
}

export function localStore(key = 'ritme') {
  const listeners = [];
  const emit = () => listeners.forEach(f => f());
  const load = () => {
    try { const s = JSON.parse(localStorage.getItem(key)); if (s?.data) return { me: s.me, data: { ...emptyData(), ...s.data } }; } catch { /* leeg of kapot */ }
    return { me: null, data: emptyData() };
  };
  const store = {
    kind: 'local', ...load(),
    onChange: f => listeners.push(f),
    set(table, id, row) { store.data[table][id] = { ...store.data[table][id], ...row }; return store.save(); },
    remove(table, id) { delete store.data[table][id]; return store.save(); },
    login(id) { store.me = id; return store.save(); },
    restore(backup) { store.me = backup.me; store.data = backup.data; return store.save(); },
    backup: () => JSON.stringify({ app: 'ritme', version: 1, me: store.me, data: store.data }),
    save() {
      let ok = true;
      try { localStorage.setItem(key, JSON.stringify({ me: store.me, data: store.data })); } catch { ok = false; }
      emit();
      return ok;
    },
  };
  // Een tweede tabblad dat iets opslaat
  addEventListener('storage', e => { if (e.key === key) { Object.assign(store, load()); emit(); } });
  return store;
}

/** Opslag in het geheugen, voor het voorbeeld. Verdwijnt bij sluiten. */
export function memoryStore({ me, data }) {
  const listeners = [], emit = () => { listeners.forEach(f => f()); return true; };
  return {
    kind: 'demo', me, data,
    onChange: f => listeners.push(f),
    set(table, id, row) { data[table][id] = { ...data[table][id], ...row }; return emit(); },
    remove(table, id) { delete data[table][id]; return emit(); },
  };
}
