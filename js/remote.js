// Praat met Supabase. De enige plek die de bibliotheek kent; cloud.js bepaalt wat er wanneer verstuurd wordt.
import { createClient } from './vendor/supabase.js';

const PAGE = 1000; // Supabase geeft nooit meer dan 1000 rijen per keer
// Er is geen mail: een gebruikersnaam wordt een adres dat nergens bestaat.
const address = username => `${username}@aurelius.invalid`;

/** Fout met `retry`: true bij een storing of geen internet, false als de database het echt weigert. */
export function remoteError(error, status) {
  const refused = [400, 403, 409, 422].includes(status);
  return Object.assign(new Error(error.message || 'Geen verbinding'), { retry: !refused, code: error.code, status });
}
async function result(request) {
  const { data, error, status } = await request;
  if (error) throw remoteError(error, status);
  return data;
}

export function supabaseRemote({ url, key }) {
  const client = createClient(url, key, { auth: { storageKey: 'ritme-login', detectSessionInUrl: false } });
  const signedIn = ({ data, error }) => {
    if (error) throw remoteError(error, error.status);
    return data.session?.user.id ?? null;
  };
  let channel = null;
  return {
    signIn: async (username, password) => signedIn(await client.auth.signInWithPassword({ email: address(username), password })),
    signUp: async (username, password) => signedIn(await client.auth.signUp({ email: address(username), password })),
    signOut: () => client.auth.signOut({ scope: 'local' }),
    setPassword: async password => { const { error } = await client.auth.updateUser({ password }); if (error) throw remoteError(error, error.status); },
    /** Meldt de gebruikers-id, of null als je bent uitgelogd. Zonder internet blijft het stil: dan weten we het niet. */
    onUser(tell) {
      // setTimeout: binnen deze functie mag je de bibliotheek niet opnieuw aanroepen.
      client.auth.onAuthStateChange((event, session) => {
        if (session) setTimeout(tell, 0, session.user.id); else if (event === 'SIGNED_OUT') setTimeout(tell, 0, null);
      });
      client.auth.getSession().then(({ data, error }) => { if (!error && !data.session) tell(null); });
    },
    async list(table, key) {
      const all = [];
      for (;;) {
        const rows = await result(client.from(table).select('*').order(key).range(all.length, all.length + PAGE - 1));
        all.push(...rows);
        if (rows.length < PAGE) return all;
      }
    },
    // defaultToNull false: velden die in een rij ontbreken krijgen de standaardwaarde uit de database.
    upsert: (table, rows, key, ignoreDuplicates) => result(client.from(table).upsert(rows, { onConflict: key, ignoreDuplicates, defaultToNull: false })),
    update: (table, id, row) => result(client.from(table).update(row).eq('id', id)),
    remove: (table, ids) => result(client.from(table).delete().in('id', ids)),
    rpc: (name, args) => result(client.rpc(name, args)),
    /** Live wijzigingen. `ready` volgt na elke (her)verbinding, want tussendoor kun je iets gemist hebben. */
    listen(change, ready) {
      if (channel) client.removeChannel(channel);
      channel = client.channel('groep')
        .on('postgres_changes', { event: '*', schema: 'public' }, p => change(p.table, p.eventType === 'DELETE' ? null : p.new, p.old?.id))
        .subscribe(status => { if (status === 'SUBSCRIBED') ready(); });
    },
    stop() { if (channel) client.removeChannel(channel); channel = null; },
  };
}
