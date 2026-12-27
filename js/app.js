import { addMonths, today } from './dates.js';
import { checkId, oneRepMax, rows } from './score.js';
import { localStore, memoryStore, newId, readBackup } from './store.js';
import { demoData } from './demo.js';
import * as view from './views.js';

const $ = id => document.getElementById(id), { esc, nl } = view;
const local = localStore();
let store = local, form = null, seen = today(), toastTimer;
const ui = { tab: 'today', day: seen, month: seen.slice(0, 7), mine: true, exercise: '', person: null, habit: null };

// ---------- tekenen
function render() {
  const now = today();
  if (now !== seen) { // na middernacht mee naar de nieuwe dag
    if (ui.day === seen) ui.day = now;
    if (ui.month === seen.slice(0, 7)) ui.month = now.slice(0, 7);
    seen = now;
  }
  const { data, me, kind } = store, state = { ...ui, data, me, kind }, member = data.members[me], focus = document.activeElement?.id;
  if (ui.habit && !data.habits[ui.habit]) ui.habit = null;
  $('demo').hidden = kind !== 'demo';
  document.querySelector('nav').hidden = !member;
  $('app').innerHTML = !member ? view.welcome() : ui.habit ? view.habitView(state) : ui.person ? view.personView(state)
    : { today: view.todayView, group: view.groupView, goals: view.goalsView, lifts: view.liftsView }[ui.tab](state);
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
const TABLE = { habit: 'habits', goal: 'goals', lift: 'lifts' };
const number = v => { const n = parseFloat(String(v ?? '').replace(',', '.')); return Number.isFinite(n) ? n : null; };
function openForm(kind, id, preset = {}) {
  const row = { ...(id ? store.data[TABLE[kind]]?.[id] : {}), ...preset }, v = (key, other = '') => esc(row[key] ?? other), now = today();
  form = { kind, id };
  const [title, fields, button = 'Opslaan', removal] = {
    habit: () => [id ? 'Habit aanpassen' : 'Nieuwe habit', `<label>Wat ga je doen?<input id="f-name" maxlength="40" required value="${v('name')}"></label><div class="two"><label>Hoe vaak?<select id="f-freq">${[7, 6, 5, 4, 3, 2, 1].map(n => `<option value="${n}" ${+(row.freq ?? 7) === n ? 'selected' : ''}>${n === 7 ? 'Elke dag' : n + '× per week'}</option>`).join('')}</select></label><label>Telt vanaf<input id="f-start" type="date" required max="${now}" value="${v('start', now)}"></label></div>`, 'Opslaan', 'Stop met deze habit'],
    goal: () => [id ? 'Goal bijwerken' : 'Nieuwe goal', `<label>Wat wil je bereiken?<input id="f-title" maxlength="60" required value="${v('title')}"></label><div class="two"><label>Streefgetal (mag leeg)<input id="f-target" inputmode="decimal" value="${v('target')}"></label><label>Eenheid<input id="f-unit" maxlength="12" placeholder="kg, boeken, km" value="${v('unit')}"></label><label>Begin<input id="f-from" inputmode="decimal" value="${v('from', 0)}"></label><label>Nu<input id="f-current" inputmode="decimal" value="${v('current', 0)}"></label></div><label>Deadline (mag leeg)<input id="f-due" type="date" value="${v('due')}"></label>${id && row.target == null ? `<label class="check"><input id="f-done" type="checkbox" ${row.done ? 'checked' : ''}>Gehaald</label>` : ''}`, 'Opslaan', 'Verwijder goal'],
    lift: () => [id ? 'Lift aanpassen' : 'PR loggen', `<label>Oefening<input id="f-exercise" list="lifts" maxlength="30" required value="${v('exercise')}"></label><div class="two"><label>Gewicht in kg<input id="f-kg" inputmode="decimal" required value="${v('kg')}"></label><label>Reps<input id="f-reps" inputmode="numeric" required value="${v('reps', 1)}"></label></div><label>Datum<input id="f-date" type="date" required max="${now}" value="${v('date', now)}"></label>`, 'Opslaan', 'Verwijder lift'],
    push: () => [`Push voor ${esc(store.data.members[ui.person]?.name)}`, '<label>Bericht<input id="f-text" maxlength="140" required></label>', 'Versturen'],
    profile: () => ['Naam aanpassen', `<label>Je naam<input id="f-name" maxlength="24" required value="${esc(store.data.members[store.me]?.name)}"></label>`],
    backup: () => ['Back-up maken', '<p>Je gegevens staan alleen op dit toestel. Bewaar af en toe een back-up, vooral voordat je je browser opschoont.</p>', 'Downloaden'],
    restore: () => ['Back-up terugzetten', `<p>${local.me ? 'Dit vervangt alles wat nu op dit toestel staat.' : 'Kies het bestand dat je eerder downloadde.'}</p><label>Bestand<input id="f-file" type="file" accept=".json,application/json" required></label>`, 'Terugzetten'],
  }[kind]();
  $('dlg').innerHTML = `<form id="form"><h2 id="dlgt">${title}</h2>${fields}<div class="row"><button class="btn grow">${button}</button><button type="button" class="btn alt" data-a="close">Annuleer</button></div>${id && removal ? `<button type="button" class="link" id="remove" data-a="remove">${removal}</button>` : ''}</form>`;
  $('dlg').showModal();
}
const closeForm = () => $('dlg').close();
$('dlg').addEventListener('close', () => { form = null; });

const submit = {
  habit(x, id) { if (x.start > today()) return toast('De startdatum kan niet in de toekomst liggen.'); return save('habits', id, { name: x.name, freq: +x.freq, start: x.start }); },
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
  push: x => sendPush(x.text),
  profile: x => save('members', store.me, { name: x.name }),
  backup() {
    const url = URL.createObjectURL(new Blob([local.backup()], { type: 'application/json' }));
    Object.assign(document.createElement('a'), { href: url, download: `aurelius-${today()}.json` }).click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return true;
  },
  async restore() {
    let backup;
    try { backup = readBackup(await $('f-file').files[0].text()); } catch { return toast('Dit is geen back-up van Aurelius.'); }
    if (saved(local.restore(backup))) toast('Back-up teruggezet.');
    return true;
  },
};
async function sendPush(text) {
  const to = ui.person;
  if (await save('pushes', newId(), { from: store.me, to, text, at: Date.now() })) toast(`Push gestuurd naar ${store.data.members[to].name}`);
  return true;
}

// ---------- knoppen (data-a="...")
function useStore(next, tab) { store = next; Object.assign(ui, { tab, person: null, habit: null, day: today(), month: today().slice(0, 7) }); scrollTo(0, 0); }
const actions = {
  tab({ v }) { Object.assign(ui, { tab: v, person: null, habit: null, month: today().slice(0, 7) }); scrollTo(0, 0); },
  back() { if (ui.habit) ui.habit = null; else ui.person = null; scrollTo(0, 0); },
  day({ v }) { ui.day = v; },
  month({ v }) { ui.month = addMonths(ui.month, +v); },
  habit({ id }) { ui.habit = id; ui.month = ui.day.slice(0, 7); scrollTo(0, 0); },
  person({ id }) { ui.person = id; scrollTo(0, 0); },
  mine({ v }) { ui.mine = !!v; },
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
  undemo() { useStore(local, 'today'); },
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
    await save('members', id, { name, color: 0, at: Date.now() }); local.login(id);
    navigator.storage?.persist?.(); // vraagt de browser de gegevens niet zomaar op te ruimen
    return;
  }
  const { kind, id } = form, x = Object.fromEntries([...$('form').querySelectorAll('input,select')].map(e => [e.id.slice(2), e.type === 'checkbox' ? e.checked : e.value.trim()]));
  if (['name', 'title', 'exercise', 'text'].some(k => x[k] === '')) return toast('Vul eerst iets in.');
  const key = id || newId();
  if (!id && TABLE[kind] && await submit[kind](x, key)) { await save(TABLE[kind], key, { member: store.me, at: Date.now() }); closeForm(); }
  else if ((id || !TABLE[kind]) && await submit[kind](x, key)) closeForm();
  render();
});
document.addEventListener('visibilitychange', () => { if (!document.hidden && today() !== seen) render(); });

local.onChange(render);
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
