import { addMonths, today } from './dates.js';
import { checkId, oneRepMax, rows } from './score.js';
import { localStore, memoryStore, newId, readBackup } from './store.js';
import { demoData } from './demo.js';
import * as view from './views.js';
import { SUPABASE } from './config.js';

const $ = id => document.getElementById(id), { esc, nl } = view;
const local = localStore();
// Zonder gegevens in config.js blijft alles op dit toestel en wordt de Supabase-bibliotheek niet geladen.
const cloud = SUPABASE && await (async () => {
  const [{ cloudStore, username }, { supabaseRemote }] = await Promise.all([import('./cloud.js'), import('./remote.js')]);
  return Object.assign(cloudStore(supabaseRemote(SUPABASE)), { username });
})();
const notify = cloud && SUPABASE.push ? (await import('./notify.js')).notifications(cloud.rpc, SUPABASE.push) : null;
const main = cloud || local;
let store = main, form = null, seen = today(), toastTimer, drawn = '', busy = false;
const ui = { signup: false, notify: 'none', tab: 'today', day: seen, month: seen.slice(0, 7), mine: true, exercise: '', gym: 'lifts', person: null, habit: null };

// ---------- tekenen
function render() {
  const now = today();
  if (now !== seen) { // na middernacht mee naar de nieuwe dag
    if (ui.day === seen) ui.day = now;
    if (ui.month === seen.slice(0, 7)) ui.month = now.slice(0, 7);
    seen = now;
  }
  const { data, me, kind } = store, state = { ...ui, data, me, kind, old: !!local.me }, gate = kind === 'cloud' ? store.gate : null, member = !gate && data.members[me], focus = document.activeElement?.id;
  if (ui.habit && !data.habits[ui.habit]) ui.habit = null;
  $('demo').hidden = kind !== 'demo';
  document.querySelector('nav').hidden = !member;
  const html = gate ? view.gateView(gate, ui.signup) : !member ? view.welcome() : ui.habit ? view.habitView(state) : ui.person ? view.personView(state)
    : { today: view.todayView, group: view.groupView, goals: view.goalsView, gym: view.gymView }[ui.tab](state);
  if (html !== drawn) $('app').innerHTML = drawn = html; // anders verdwijnt wat je net typt als er live iets binnenkomt
  $('tabs').innerHTML = view.tabs(ui.tab);
  $('lifts').innerHTML = [...new Set(['Bench press', 'Squat', 'Deadlift', 'Overhead press', 'Pull-up', 'Barbell row', ...rows(data.lifts).map(l => l.exercise)])].map(x => `<option value="${esc(x)}">`).join('');
  if (focus) $(focus)?.focus({ preventScroll: true });
}
function toast(text) {
  $('toast').textContent = text; $('toast').hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { $('toast').hidden = true; }, 4500);
}
const saved = ok => { if (!ok) toast('Opslaan is niet gelukt. De opslag van je browser is vol of staat uit.'); return ok; };
const save = async (...args) => saved(await store.set(...args));
const remove = async (...args) => saved(await store.remove(...args));

// ---------- formulieren
const TABLE = { habit: 'habits', goal: 'goals', lift: 'lifts', weight: 'weights', food: 'food', workout: 'workouts' };
const DEFAULT_HABITS = ['Lezen', 'Mediteren of bidden', 'Gratitude'];
const number = v => { const n = parseFloat(String(v ?? '').replace(',', '.')); return Number.isFinite(n) ? n : null; };
function openForm(kind, id, preset = {}) {
  const own = store.data.members[store.me] ?? {}, row = { ...(id ? store.data[TABLE[kind]]?.[id] : {}), ...preset }, v = (key, other = '') => esc(row[key] ?? other), now = today();
  form = { kind, id };
  const [title, fields, button = 'Opslaan', removal] = {
    habit: () => [id ? 'Habit aanpassen' : 'Nieuwe habit', `<label>Wat ga je doen?<input id="f-name" maxlength="40" required value="${v('name')}"></label><label>Hoe vaak?<select id="f-freq">${[7, 6, 5, 4, 3, 2, 1].map(n => `<option value="${n}" ${+(row.freq ?? 7) === n ? 'selected' : ''}>${n === 7 ? 'Elke dag' : n + '× per week'}</option>`).join('')}</select></label>`, 'Opslaan', 'Stop met deze habit'],
    goal: () => [id ? 'Goal bijwerken' : 'Nieuwe goal', `<label>Wat wil je bereiken?<input id="f-title" maxlength="60" required value="${v('title')}"></label><div class="two"><label>Streefgetal (mag leeg)<input id="f-target" inputmode="decimal" value="${v('target')}"></label><label>Eenheid<input id="f-unit" maxlength="12" placeholder="kg, boeken, km" value="${v('unit')}"></label><label>Begin<input id="f-from" inputmode="decimal" value="${v('from', 0)}"></label><label>Nu<input id="f-current" inputmode="decimal" value="${v('current', 0)}"></label></div><label>Deadline (mag leeg)<input id="f-due" type="date" value="${v('due')}"></label>${id && row.target == null ? `<label class="check"><input id="f-done" type="checkbox" ${row.done ? 'checked' : ''}>Gehaald</label>` : ''}`, 'Opslaan', 'Verwijder goal'],
    lift: () => [id ? 'Lift aanpassen' : 'PR loggen', `<label>Oefening<input id="f-exercise" list="lifts" maxlength="30" required value="${v('exercise')}"></label><div class="two"><label>Gewicht in kg<input id="f-kg" inputmode="decimal" required value="${v('kg')}"></label><label>Reps<input id="f-reps" inputmode="numeric" required value="${v('reps', 1)}"></label></div><label>Datum<input id="f-date" type="date" required max="${now}" value="${v('date', now)}"></label>`, 'Opslaan', 'Verwijder lift'],
    weight: () => [id ? 'Meting aanpassen' : 'Gewicht loggen', `<div class="two"><label>Gewicht in kg<input id="f-kg" inputmode="decimal" required value="${v('kg')}"></label><label>Datum<input id="f-date" type="date" required max="${now}" value="${v('date', now)}"></label></div>`, 'Opslaan', 'Verwijder meting'],
    food: () => [id ? 'Eten aanpassen' : 'Eten toevoegen', `<label>Wat at je?<input id="f-name" maxlength="40" required value="${v('name')}"></label><div class="two"><label>Kcal<input id="f-kcal" inputmode="numeric" required value="${v('kcal')}"></label><label>Eiwit in g (mag leeg)<input id="f-protein" inputmode="decimal" value="${v('protein')}"></label></div><label>Datum<input id="f-date" type="date" required max="${now}" value="${v('date', ui.day)}"></label>`, 'Opslaan', 'Verwijder dit'],
    workout: () => [id ? 'Training aanpassen' : 'Training loggen', `<label>Sport<input id="f-sport" list="sports" maxlength="30" required value="${v('sport')}"></label><div class="two"><label>Minuten (mag leeg)<input id="f-minutes" inputmode="numeric" value="${v('minutes')}"></label><label>Km (mag leeg)<input id="f-km" inputmode="decimal" value="${v('km')}"></label></div><label>Datum<input id="f-date" type="date" required max="${now}" value="${v('date', now)}"></label>`, 'Opslaan', 'Verwijder training'],
    weightGoal: () => ['Doelgewicht', `<label>Doel in kg (leeg is geen doel)<input id="f-goalWeight" inputmode="decimal" value="${esc(own.goalWeight)}"></label>`],
    foodGoal: () => ['Dagdoel', `<div class="two"><label>Kcal per dag<input id="f-kcalGoal" inputmode="numeric" value="${esc(own.kcalGoal)}"></label><label>Eiwit in g per dag<input id="f-proteinGoal" inputmode="numeric" value="${esc(own.proteinGoal)}"></label></div><p class="dim">Laat leeg wat je niet wilt bijhouden.</p>`],
    push: () => [`Push voor ${esc(store.data.members[ui.person]?.name)}`, '<label>Bericht<input id="f-text" maxlength="140" required></label>', 'Versturen'],
    profile: () => ['Profiel aanpassen', `<label>Je naam<input id="f-name" maxlength="24" required value="${esc(own.name)}"></label><label class="check"><input id="f-share" type="checkbox" ${own.share ? 'checked' : ''}>Deel mijn gewicht en kcal met de groep</label>`],
    backup: () => ['Back-up maken', cloud ? '<p>Dit bestand bevat alleen je eigen gegevens. Bewaar er af en toe een, want de database maakt zelf geen back-ups.</p>' : '<p>Je gegevens staan alleen op dit toestel. Bewaar af en toe een back-up, vooral voordat je je browser opschoont.</p>', 'Downloaden'],
    adopt: () => ['Gegevens overnemen', '<p>Op dit toestel staan nog habits en metingen van voordat de groep online ging. Wil je die in je account zetten? Gewicht en voeding blijven privé.</p>', 'Overnemen'],
    notify: () => ({
      off: ['Meldingen aanzetten', '<p>Je krijgt een melding als een vriend je een push stuurt. Je telefoon vraagt zo om toestemming. Kies dan "Sta toe": na weigeren kan de app het niet nog eens vragen.</p>', 'Aanzetten'],
      on: ['Meldingen uitzetten', '<p>Je krijgt op dit toestel geen melding meer bij een push.</p>', 'Uitzetten'],
      install: ['Meldingen op iPhone', '<p>Dit werkt alleen als de app op je beginscherm staat. Open deze pagina in Safari, tik op de deelknop en kies "Zet op beginscherm". Open de app daarna vanaf je beginscherm en log daar in.</p>', 'Begrepen'],
      blocked: ['Meldingen geblokkeerd', '<p>Je hebt meldingen voor deze app geweigerd. Zet ze weer aan bij de instellingen van je telefoon of browser.</p>', 'Begrepen'],
    })[ui.notify],
    password: () => ['Wachtwoord wijzigen', '<label>Nieuw wachtwoord<input id="f-password" type="password" minlength="8" autocomplete="new-password" required></label>'],
    restore: () => [cloud ? 'Back-up overnemen' : 'Back-up terugzetten', `<p>${cloud ? 'Kies een back-up. Wat al in je account staat blijft zoals het is, alleen wat ontbreekt komt erbij.' : local.me ? 'Dit vervangt alles wat nu op dit toestel staat.' : 'Kies het bestand dat je eerder downloadde.'}</p><label>Bestand<input id="f-file" type="file" accept=".json,application/json" required></label>`, cloud ? 'Overnemen' : 'Terugzetten'],
  }[kind]();
  $('dlg').innerHTML = `<form id="form"><h2 id="dlgt">${title}</h2>${fields}<div class="row"><button class="btn grow">${button}</button><button type="button" class="btn alt" data-a="close">Annuleer</button></div>${id && removal ? `<button type="button" class="link" id="remove" data-a="remove">${removal}</button>` : ''}</form>`;
  $('dlg').showModal();
}
const closeForm = () => $('dlg').close();
$('dlg').addEventListener('close', () => { form = null; });

const submit = {
  habit(x, id) { return save('habits', id, { name: x.name, freq: +x.freq, start: store.data.habits[id]?.start ?? today() }); },
  goal(x, id) {
    const target = number(x.target);
    if (x.target && target == null) return toast('Vul bij het streefgetal een getal in.');
    return save('goals', id, { title: x.title, target, unit: x.unit, from: number(x.from) ?? 0, current: number(x.current) ?? 0, due: x.due, done: !!x.done });
  },
  lift(x, id) {
    const kg = number(x.kg), reps = Math.round(number(x.reps) ?? 0), key = x.exercise.toLowerCase();
    if (!(kg > 0 && reps > 0)) return toast('Vul een gewicht en minstens 1 rep in.');
    const same = rows(store.data.lifts).filter(l => l.exercise.toLowerCase() === key), lift = { exercise: same[0]?.exercise ?? x.exercise, kg, reps, date: x.date };
    const mine = same.filter(l => l.member === store.me && l.id !== id);
    if (mine.length && mine.every(l => oneRepMax(l) < oneRepMax(lift))) toast(`Nieuw PR op ${lift.exercise}: ${nl(kg)} kg × ${reps}`);
    ui.exercise = key;
    return save('lifts', id, lift);
  },
  weight(x, id) { const kg = number(x.kg); if (!(kg >= 25 && kg <= 350)) return toast('Vul een gewicht in kg in.'); return save('weights', id, { kg, date: x.date }); },
  food(x, id) { const kcal = Math.round(number(x.kcal) ?? -1); if (kcal < 0) return toast('Vul het aantal kcal in.'); return save('food', id, { name: x.name, kcal, protein: Math.max(0, number(x.protein) ?? 0), date: x.date }); },
  workout: (x, id) => save('workouts', id, { sport: x.sport, minutes: Math.max(0, number(x.minutes) ?? 0), km: Math.max(0, number(x.km) ?? 0), date: x.date }),
  weightGoal(x) { const kg = number(x.goalWeight); if (x.goalWeight && !(kg >= 25 && kg <= 350)) return toast('Vul een gewicht in kg in.'); return save('members', store.me, { goalWeight: kg }); },
  foodGoal(x) {
    const kcal = number(x.kcalGoal), protein = number(x.proteinGoal);
    if (x.kcalGoal && !(kcal >= 1500 && kcal <= 8000)) return toast('Kies een dagdoel tussen 1500 en 8000 kcal. Lager alleen in overleg met een arts of diëtist.');
    return save('members', store.me, { kcalGoal: kcal, proteinGoal: protein > 0 ? protein : null });
  },
  push: x => sendPush(x.text),
  profile: x => save('members', store.me, { name: x.name, share: x.share }),
  backup() {
    const url = URL.createObjectURL(new Blob([main.backup()], { type: 'application/json' }));
    Object.assign(document.createElement('a'), { href: url, download: `aurelius-${today()}.json` }).click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return true;
  },
  async restore() {
    let backup;
    try { backup = readBackup(await $('f-file').files[0].text()); } catch { return toast('Dit is geen back-up van Aurelius.'); }
    if (cloud) adopted(cloud.adopt(backup));
    else if (saved(local.restore(backup))) toast('Back-up teruggezet.');
    return true;
  },
  adopt() { adopted(cloud.adopt(local)); return true; },
  async notify() {
    try {
      if (ui.notify === 'off') toast(await notify.on() ? 'Meldingen staan aan.' : 'Meldingen staan nog uit.');
      if (ui.notify === 'on') { await notify.off(); toast('Meldingen staan uit.'); }
    } catch { toast('Dat is niet gelukt. Controleer je internet en probeer het opnieuw.'); }
    await checkNotify();
    return true;
  },
  async password(x) {
    if (x.password.length < 8) return toast('Kies een wachtwoord van minstens 8 tekens.');
    try { await cloud.setPassword(x.password); } catch (e) { return toast(problem(e)); }
    toast('Wachtwoord gewijzigd.');
    return true;
  },
};
async function checkNotify() { if (notify) { ui.notify = await notify.state().catch(() => 'none'); render(); } }
const adopted = count => toast(count ? `Overgenomen: ${count} ${count === 1 ? 'regel' : 'regels'}.` : 'Alles stond al in je account.');
function problem(e) {
  if (e.code === 'P0001') return e.message + '.'; // onze eigen meldingen uit join_group
  return { invalid_credentials: 'Gebruikersnaam of wachtwoord klopt niet.', user_already_exists: 'Deze gebruikersnaam is al bezet.', email_exists: 'Deze gebruikersnaam is al bezet.',
    weak_password: 'Dit wachtwoord is te zwak. Kies een langer wachtwoord.', same_password: 'Dit is je huidige wachtwoord.', over_request_rate_limit: 'Te veel pogingen. Wacht een paar minuten.',
    no_session: 'Inloggen kan nog niet: zet "Confirm email" uit in Supabase.' }[e.code] ?? (e.status >= 400 && e.status < 500 ? 'Dat is niet gelukt. Probeer het opnieuw.' : 'Geen verbinding. Controleer je internet en probeer het opnieuw.');
}
/** Formulieren van de schermen voor het inloggen. */
const enter = {
  async login() {
    const name = cloud.username($('login-name').value), password = $('login-password').value;
    if (!name) return toast('Een gebruikersnaam heeft 3 tot 24 letters, cijfers of streepjes.');
    if (ui.signup && password.length < 8) return toast('Kies een wachtwoord van minstens 8 tekens.');
    await cloud.login(name, password, ui.signup);
    ui.signup = false;
    navigator.storage?.persist?.();
  },
  async group() {
    const code = $('group-code').value.trim(), name = $('group-name').value.trim();
    if (!code || !name) return toast('Vul de code en je naam in.');
    await cloud.join(code, name);
    // Staan er nog gegevens op dit toestel, dan komen de habits daaruit (zie offerImport).
    if (!cloud.gate && !local.me && !rows(cloud.data.habits).some(h => h.member === cloud.me)) addDefaults();
  },
};
function offerImport() {
  if (cloud && store === cloud && !cloud.gate && local.me && !cloud.imported && !$('dlg').open) { cloud.skipImport(); openForm('adopt'); render(); }
}
async function sendPush(text) {
  const to = ui.person;
  if (await save('pushes', newId(), { from: store.me, to, text, at: Date.now() })) toast(`Push gestuurd naar ${store.data.members[to].name}`);
  return true;
}

function addDefaults() {
  DEFAULT_HABITS.forEach((name, i) => save('habits', newId(), { member: store.me, name, freq: 7, start: today(), at: Date.now() + i }));
}

// ---------- knoppen (data-a="...")
function useStore(next, tab) { store = next; Object.assign(ui, { tab, gym: 'lifts', person: null, habit: null, day: today(), month: today().slice(0, 7) }); scrollTo(0, 0); }
const actions = {
  tab({ v }) { Object.assign(ui, { tab: v, person: null, habit: null, day: today(), month: today().slice(0, 7) }); scrollTo(0, 0); },
  back() { if (ui.habit) ui.habit = null; else ui.person = null; scrollTo(0, 0); },
  day({ v }) { ui.day = v; },
  month({ v }) { ui.month = addMonths(ui.month, +v); },
  habit({ id }) { ui.habit = id; ui.month = ui.day.slice(0, 7); scrollTo(0, 0); },
  person({ id }) { ui.person = id; scrollTo(0, 0); },
  mine({ v }) { ui.mine = !!v; },
  gym({ v }) { ui.gym = v; ui.day = today(); },
  again({ id }) { const { name, kcal, protein } = store.data.food[id]; save('food', newId(), { member: store.me, name, kcal, protein, date: ui.day, at: Date.now() }); toast(`${name} toegevoegd`); },
  defaults: addDefaults,
  exercise({ v }) { ui.exercise = v; },
  tick({ id, v }) { const key = checkId(id, v); if (key in store.data.checks) remove('checks', key); else save('checks', key, { habit: id, day: v }); },
  push({ v }) { sendPush(v); },
  form({ v, id, n }) { openForm(v, id, n ? { name: n } : {}); },
  close: closeForm,
  remove() {
    const { kind, id } = form, button = $('remove');
    if (!button.dataset.sure) { button.dataset.sure = 1; button.textContent = 'Zeker weten? Tik nog een keer'; return; }
    closeForm();
    // Een habit stopt vanaf vandaag, zodat eerdere maanden blijven kloppen.
    if (kind === 'habit' && store.data.habits[id].start < today()) { ui.habit = null; save('habits', id, { end: today() }); } else remove(TABLE[kind], id);
  },
  demo() { const demo = memoryStore(demoData()); demo.onChange(render); useStore(demo, 'group'); },
  undemo() { useStore(main, 'today'); },
  signup() { ui.signup = !ui.signup; },
  async logout() {
    if (cloud.waiting) await cloud.sync();
    if (!cloud.waiting) await notify?.off().catch(() => {}); // anders komen jouw pushes nog op dit toestel binnen
    if (await cloud.logout()) { useStore(cloud, 'today'); checkNotify(); } else toast('Er staan nog wijzigingen klaar. Uitloggen kan zodra die zijn verstuurd, met internet.');
    render();
  },
};
document.addEventListener('click', event => {
  if (event.target === $('dlg')) return closeForm();
  const button = event.target.closest('[data-a]');
  if (button) { actions[button.dataset.a](button.dataset); render(); }
});
document.addEventListener('submit', async event => {
  event.preventDefault();
  if (event.target.id === 'join') {
    const name = $('join-name').value.trim(); if (!name) return;
    const id = newId(); document.activeElement?.blur();
    await save('members', id, { name, color: 0, at: Date.now() }); local.login(id); addDefaults();
    navigator.storage?.persist?.(); // vraagt de browser de gegevens niet zomaar op te ruimen
    return;
  }
  if (enter[event.target.id]) {
    if (busy) return;
    busy = true;
    try { await enter[event.target.id](); } catch (e) { toast(problem(e)); } finally { busy = false; }
    render(); offerImport();
    return;
  }
  const { kind, id } = form, x = Object.fromEntries([...$('form').querySelectorAll('input,select')].map(e => [e.id.slice(2), e.type === 'checkbox' ? e.checked : e.type === 'password' ? e.value : e.value.trim()]));
  if (['name', 'title', 'exercise', 'text', 'sport'].some(k => x[k] === '')) return toast('Vul eerst iets in.');
  const key = id || (kind === 'weight' ? `${store.me}_${x.date}` : newId()); // één meting per dag
  if (!id && TABLE[kind] && await submit[kind](x, key)) { await save(TABLE[kind], key, { member: store.me, at: Date.now() }); closeForm(); }
  else if ((id || !TABLE[kind]) && await submit[kind](x, key)) closeForm();
  render();
});
document.addEventListener('visibilitychange', () => { if (!document.hidden && today() !== seen) render(); });

main.onChange(render);
if (cloud) {
  cloud.onProblem(() => toast('Een wijziging is geweigerd en teruggedraaid.'));
  cloud.onChange(offerImport);
  cloud.start();
  checkNotify();
  if (cloud.me) notify?.refresh().catch(() => {});
}
render();
if ('serviceWorker' in navigator) {
  const updating = !!navigator.serviceWorker.controller; // niet herladen bij het allereerste bezoek
  let waiting = false;
  const reload = () => { if (waiting && !form && store.data.members[store.me]) location.reload(); };
  navigator.serviceWorker.addEventListener('controllerchange', () => { waiting = updating; reload(); });
  $('dlg').addEventListener('close', () => setTimeout(reload, 500)); // eerst het formulier laten opslaan
  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(registration => {
    document.addEventListener('visibilitychange', () => { if (!document.hidden) registration.update().catch(() => {}); });
  }).catch(() => {});
}
