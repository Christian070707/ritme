// Zet data om in HTML. Alles wat een gebruiker typte gaat door esc().
import { addDays, addMonths, daysBetween, format, monthDays, monthName, today, weekday } from './dates.js';
import { dayShare, goalShare, habitScore, habitsOf, isActive, isDone, monthScore, oneRepMax, rows, weekCount } from './score.js';

export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
export const nl = n => Number(n).toLocaleString('nl-NL', { maximumFractionDigits: 1 });
const CHECK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5 10 17.5 19.5 7"/></svg>';
const member = (ui, id) => ui.data.members[id] || { name: 'Oud-lid' };
const avatar = (ui, id) => `<span class="avatar" aria-hidden="true">${esc([...(member(ui, id).name || '?')][0].toUpperCase())}</span>`;
const pct = s => s.pct == null ? '–' : s.pct + '%';
const bar = share => `<div class="progress"><i style="width:${share * 100}%"></i></div>`;
const head = (title, sub, extra = '', back = '') =>
  `<header><div class="wrap">${back ? `<button class="link" data-a="back">${back}</button>` : ''}<h1>${title}</h1><p class="dim">${sub}</p>${extra}</div></header>`;

/** Zuil met een groef per dag. De hoogte is het deel van de habits dat die dag gedaan is. */
function flutes(ui, id, month) {
  const habits = habitsOf(ui.data, id), now = today();
  return `<div class="flutes" aria-hidden="true">${monthDays(month).map(day =>
    `<i ${day > now ? 'class="later"' : ''} style="--s:${day > now ? 0 : dayShare(ui.data, habits, day)}"></i>`).join('')}</div>`;
}
const monthPicker = ui => `<div class="row"><button class="link" id="month-prev" data-a="month" data-v="-1">Vorige</button><h2 class="grow" style="text-align:center">${monthName(ui.month)}</h2><button class="link" id="month-next" data-a="month" data-v="1" ${ui.month >= today().slice(0, 7) ? 'disabled' : ''}>Volgende</button></div>`;
const often = h => h.freq < 7 ? `${h.freq}× per week` : 'elke dag';

const COLUMN = `<svg viewBox="0 0 230 330" preserveAspectRatio="xMaxYMin slice" aria-hidden="true"><defs>
  <linearGradient id="stone"><stop offset="0" stop-color="#f6f3f1"/><stop offset=".55" stop-color="#cfc8c8"/><stop offset="1" stop-color="#7d6b74"/></linearGradient>
  <linearGradient id="flute"><stop offset="0" stop-color="#3a1220" stop-opacity=".5"/><stop offset="1" stop-color="#3a1220" stop-opacity=".08"/></linearGradient></defs>
  <path fill="url(#stone)" d="M22 40h186v24H22zM30 68h170c-4 20-18 30-32 34H62c-14-4-28-14-32-34zM62 106h106v7H62zM64 117h102l8 230H56z"/>
  <path fill="#3a1220" opacity=".28" d="M30 64h170v4H30zM62 102h106v4H62zM64 113h102v4H64z"/>
  <path fill="url(#flute)" d="${[[67, 6], [77, 9], [90, 12], [106, 14], [124, 12], [140, 9], [153, 6]].map(([x, w]) => { const f = n => (115 + (n - 115) * 1.16).toFixed(1); return `M${x} 134a${w / 2} 9 0 0 1 ${w} 0L${f(x + w)} 347H${f(x)}z`; }).join('')}"/></svg>`;

export function welcome() {
  return `<header class="hero">${COLUMN}<div class="wrap"><h1>Aurelius tribe</h1><p class="dim" style="max-width:11em">Doe wat je je voornam, maand na maand.</p></div></header><div class="wrap">
    <section><h2>Maak je profiel</h2><p style="margin:8px 0 16px">Vink je habits af en zie hoe consistent je maand is. Eén gemiste dag maakt je maand niet stuk.</p>
    <form id="join"><label>Je naam<input id="join-name" maxlength="24" autocomplete="given-name" required></label><button class="btn">Beginnen</button></form></section>
    <section class="chips"><button data-a="demo">Bekijk een voorbeeld</button><button data-a="form" data-v="restore">Back-up terugzetten</button></section></div>`;
}

const hero = body => `<header class="hero">${COLUMN}<div class="wrap"><h1>Aurelius tribe</h1><p class="dim" style="max-width:11em">Doe wat je je voornam, maand na maand.</p></div></header><div class="wrap">${body}</div>`;
/** Schermen vóór de app, als de groep online staat. `signup` wisselt tussen inloggen en een account maken. */
export function gateView(gate, signup) {
  if (gate === 'loading') return hero('<section><h2>Je groep wordt opgehaald</h2><p style="margin-top:8px">Dit lukt alleen met internet.</p></section>');
  if (gate === 'group') return hero(`<section><h2>Word lid van de groep</h2><p style="margin:8px 0 16px">Vraag de groepscode aan wie de groep beheert.</p>
    <form id="group"><label>Groepscode<input id="group-code" autocomplete="off" autocapitalize="none" spellcheck="false" required></label><label>Je naam in de groep<input id="group-name" maxlength="24" autocomplete="given-name" required></label><button class="btn">Lid worden</button></form></section>
    <section><button class="link" data-a="logout">Uitloggen</button></section>`);
  return hero(`<section><h2>${signup ? 'Account maken' : 'Inloggen'}</h2>${signup ? '<p style="margin:8px 0 0">Bewaar je wachtwoord goed. Er is geen herstelmail: ben je het kwijt, dan stelt de beheerder een nieuw in.</p>' : ''}
    <form id="login" style="margin-top:16px"><label>Gebruikersnaam<input id="login-name" maxlength="24" autocomplete="username" autocapitalize="none" spellcheck="false" required></label><label>Wachtwoord<input id="login-password" type="password" ${signup ? 'minlength="8" autocomplete="new-password"' : 'autocomplete="current-password"'} required></label><button class="btn">${signup ? 'Account maken' : 'Inloggen'}</button></form></section>
    <section class="chips"><button data-a="signup">${signup ? 'Ik heb al een account' : 'Account maken'}</button><button data-a="demo">Bekijk een voorbeeld</button></section>`);
}

// Marcus Aurelius, Meditations, letterlijk uit de Engelse vertaling van George Long (1862, rechtenvrij).
const QUOTES = [
  ['No longer talk at all about the kind of man that a good man ought to be, but be such.', 'X.16'],
  ['In the morning when thou risest unwillingly, let this thought be present: I am rising to the work of a human being.', 'V.1'],
  ['Such as are thy habitual thoughts, such also will be the character of thy mind; for the soul is dyed by the thoughts.', 'V.16'],
  ['If a thing is difficult to be accomplished by thyself, do not think that it is impossible for man.', 'VI.19'],
  ['If it is not right, do not do it: if it is not true, do not say it.', 'XII.17'],
  ['The best way of avenging thyself is not to become like the wrong doer.', 'VI.6'],
  ['Take away thy opinion, and then there is taken away the complaint, “I have been harmed.”', 'IV.7'],
];

function dayStrip(day) {
  return `<div class="days">${[6, 5, 4, 3, 2, 1, 0].map(i => { const d = addDays(today(), -i); return `<button id="day-${i}" data-a="day" data-v="${d}" aria-pressed="${d === day}">${format(d, { weekday: 'short' })}<b>${+d.slice(8)}</b></button>`; }).join('')}</div>`;
}

export function todayView(ui) {
  const { data, me, day } = ui, now = today(), month = now.slice(0, 7);
  const score = monthScore(data, me, month), last = monthScore(data, me, addMonths(month, -1));
  const all = habitsOf(data, me), habits = all.filter(h => isActive(h, day));
  const inbox = rows(data.pushes).filter(p => p.to === me && Date.now() - p.at < 3 * 864e5).sort((a, b) => b.at - a.at).slice(0, 3);
  const quote = QUOTES[weekday(now)];
  const sub = score.pct == null ? 'Je score verschijnt na je eerste vinkje.' : `${score.hit} van ${score.goal} gehaald${last.pct == null ? '' : `, vorige maand ${last.pct}%`}`;
  return head(`${esc(member(ui, me).name)}, ${format(now, { month: 'long' })}`, sub, `<div class="num big">${pct(score)}</div>${flutes(ui, me, month)}`) + `<div class="wrap">
    ${inbox.length ? `<section><h2>Voor jou</h2><div style="height:8px"></div>${inbox.map(p => `<div class="msg"><b>${esc(member(ui, p.from).name)}</b>: ${esc(p.text)}</div>`).join('')}</section>` : ''}
    <section>${dayStrip(day)}</section>
    <section><div class="row"><h2 class="grow">${day === now ? 'Vandaag' : format(day, { weekday: 'long', day: 'numeric', month: 'long' })}</h2><button class="btn sm" id="new-habit" data-a="form" data-v="habit">Habit toevoegen</button></div>
    ${habits.length ? `<ul>${habits.map(h => {
      const id = esc(h.id), week = h.freq < 7 ? `${weekCount(data, h, day)} van ${h.freq} deze week, ` : '', s = habitScore(data, h, day.slice(0, 7));
      return `<li class="row"><button class="open" id="open-${id}" data-a="habit" data-id="${id}"><span class="name">${esc(h.name)}</span><br><span class="dim">${week}${s.goal ? Math.round(100 * s.hit / s.goal) + '% deze maand' : 'nog geen score'}</span></button><button class="tick" id="tick-${id}" data-a="tick" data-id="${id}" data-v="${day}" aria-pressed="${isDone(data, h, day)}" aria-label="${esc(h.name)} gedaan">${CHECK}</button></li>`;
    }).join('')}</ul>` : `<div class="empty"><p>${all.length ? 'Op deze dag liep er geen habit.' : 'Je hebt nog geen habits. Begin met de drie van de groep: lezen, mediteren of bidden, en gratitude.'}</p>${all.length ? '' : '<button class="btn" data-a="defaults">Voeg deze drie toe</button>'}</div>`}</section>
    <div class="quote"><p lang="en">${quote[0]}</p><p class="dim" style="margin-top:8px">Marcus Aurelius, Meditations ${quote[1]}</p></div></div>`;
}

export function habitView(ui) {
  const { data, month } = ui, h = { ...data.habits[ui.habit], id: ui.habit }, s = habitScore(data, h, month), now = today();
  const days = monthDays(month), id = esc(h.id);
  return head(esc(h.name), often(h), `<div class="num big">${s.goal ? Math.round(100 * s.hit / s.goal) + '%' : '–'}</div><p style="margin-top:8px">${s.hit} van ${s.goal} gehaald in ${monthName(month)}</p>`, 'Terug') + `<div class="wrap"><section>${monthPicker(ui)}
    <div class="cal">${['ma', 'di', 'wo', 'do', 'vr', 'za', 'zo'].map(d => `<span>${d}</span>`).join('')}${days.map((d, i) =>
      `<button id="cal-${d}" ${i ? '' : `style="grid-column:${weekday(d) + 1}"`} data-a="tick" data-id="${id}" data-v="${d}" aria-pressed="${isDone(data, h, d)}" aria-label="${format(d, { day: 'numeric', month: 'long' })}" ${d > now || !isActive(h, d) ? 'disabled' : ''}>${i + 1}</button>`).join('')}</div>
    <p class="dim" style="margin-top:12px">Tik op een dag om hem alsnog af te vinken.</p></section>
    <section><button class="btn" data-a="form" data-v="habit" data-id="${id}">Habit aanpassen</button></section></div>`;
}

// Eerbetoon aan Hamza Ahmed, door wie de groep begon.
const HAMZA = '<figure class="motto"><blockquote lang="en">Do the hard work especially when you don’t feel like it</blockquote><figcaption>Hamza Ahmed</figcaption></figure>';

export function groupView(ui) {
  const { data, me, month } = ui, now = today(), prev = addMonths(month, -1);
  const people = rows(data.members).filter(m => !m.leftAt || month < m.leftAt.slice(0, 7)).map(m => ({ ...m, score: monthScore(data, m.id, month), last: monthScore(data, m.id, prev) })).sort((a, b) => (b.score.pct ?? -1) - (a.score.pct ?? -1));
  const scored = people.filter(p => p.score.pct != null);
  const average = scored.length ? Math.round(scored.reduce((sum, p) => sum + p.score.pct, 0) / scored.length) : null;
  const news = [
    ...rows(data.pushes).map(p => ({ at: p.at, html: `<b>${esc(member(ui, p.from).name)}</b> aan ${esc(member(ui, p.to).name)}: ${esc(p.text)}` })),
    ...rows(data.lifts).filter(l => l.at).map(l => ({ at: l.at, html: `<b>${esc(member(ui, l.member).name)}</b> logde ${esc(l.exercise)}: ${nl(l.kg)} kg × ${+l.reps}` })),
    ...rows(data.workouts).filter(w => w.at).map(w => ({ at: w.at, html: `<b>${esc(member(ui, w.member).name)}</b> trainde ${esc(w.sport)}${amount(w) ? ': ' + amount(w) : ''}` })),
  ].sort((a, b) => b.at - a.at).slice(0, 10);
  return head('Aurelius tribe', average == null ? 'Nog geen scores deze maand' : people.length > 1 ? `Samen gemiddeld ${average}% consistent` : 'Je bent nu nog alleen', HAMZA) + `<div class="wrap"><section>${monthPicker(ui)}
    <ul>${people.map(p => {
      const habits = habitsOf(data, p.id).filter(h => isActive(h, now)), diff = p.score.pct != null && p.last.pct != null ? p.score.pct - p.last.pct : null;
      const status = month === now.slice(0, 7) ? `Vandaag ${habits.filter(h => isDone(data, h, now)).length} van ${habits.length}` : `${p.score.hit} van ${p.score.goal} gehaald`;
      return `<li><button class="person" id="person-${esc(p.id)}" data-a="person" data-id="${esc(p.id)}"><span class="row">${avatar(ui, p.id)}<span class="grow"><span class="name">${esc(p.name)}${p.id === me ? ' (jij)' : ''}</span><br><span class="dim">${status}${diff == null ? '' : `, ${diff >= 0 ? '+' : ''}${diff} sinds vorige maand`}</span></span><span class="num">${pct(p.score)}</span></span>${flutes(ui, p.id, month)}</button></li>`;
    }).join('')}</ul>
    <p class="dim" style="margin-top:10px">Elke streep is een dag: hoe hoger, hoe meer habits gedaan. De score zet wat je haalde tegenover wat je je voornam.</p></section>
    ${ui.kind === 'local' ? `<section><h2>Je vrienden</h2><div class="empty"><p>Je gegevens staan nu alleen op dit toestel. Zodra de groep online is gekoppeld, zie je hier iedereen.</p><button class="btn alt" style="background:var(--bg)" data-a="demo">Bekijk hoe dat eruitziet</button></div></section>` : ''}
    ${news.length ? `<section><h2>Laatste nieuws</h2>${news.map(n => `<div class="msg">${n.html}<br><span class="dim">${new Date(n.at).toLocaleString('nl-NL', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</span></div>`).join('')}</section>` : ''}</div>`;
}

export function personView(ui) {
  const { data, me, month, person } = ui, s = monthScore(data, person, month), all = habitsOf(data, person);
  const habits = all.filter(h => habitScore(data, h, month).goal || isActive(h, today()));
  const best = Object.values(rows(data.lifts).filter(l => l.member === person).reduce((o, l) => { const k = l.exercise.toLowerCase(); if (!o[k] || oneRepMax(l) > oneRepMax(o[k])) o[k] = l; return o; }, {}));
  const who = member(ui, person), weight = byDate(rows(data.weights).filter(w => w.member === person)).at(-1), kcal = who.eaten ? (who.eaten.day === today() ? who.eaten.kcal : 0) : rows(data.food).filter(f => f.member === person && f.date === today()).reduce((n, f) => n + f.kcal, 0);
  const body = who.share || person === me ? `${weight ? `<li class="row"><span class="grow">Gewicht</span><b>${nl(weight.kg)} kg${who.goalWeight ? `, doel ${nl(who.goalWeight)}` : ''}</b></li>` : ''}${kcal ? `<li class="row"><span class="grow">Vandaag gegeten</span><b>${nl(kcal)} kcal</b></li>` : ''}` : '';
  return head(esc(member(ui, person).name), `${s.hit} van ${s.goal} gehaald in ${monthName(month)}`, `<div class="num big">${pct(s)}</div>${flutes(ui, person, month)}`, 'Terug naar de groep') + `<div class="wrap">
    <section>${person === me ? `<div class="chips flat"><button data-a="form" data-v="profile">Profiel aanpassen</button>${ui.kind === 'local' ? '<button data-a="form" data-v="backup">Back-up maken</button><button data-a="form" data-v="restore">Back-up terugzetten</button>' : ui.kind === 'cloud' ? '<button data-a="form" data-v="backup">Back-up maken</button><button data-a="form" data-v="restore">Back-up overnemen</button>' + (ui.old ? '<button data-a="form" data-v="adopt">Gegevens van dit toestel overnemen</button>' : '') + '' + (ui.notify === 'none' ? '' : `<button data-a="form" data-v="notify">${ui.notify === 'on' ? 'Meldingen uitzetten' : 'Meldingen aanzetten'}</button>`) + '<button data-a="form" data-v="password">Wachtwoord wijzigen</button><button data-a="logout">Uitloggen</button>' : ''}</div>`
      : who.leftAt ? '<p class="dim">Zit niet meer in de groep.</p>'
      : `<h2>Geef een push</h2><div class="chips">${['Doe het vandaag nog', 'Je verslapt, herpak je', 'Sterk, hou vol', 'De gym wacht'].map(t => `<button data-a="push" data-v="${t}">${t}</button>`).join('')}<button data-a="form" data-v="push">Eigen tekst</button></div>`}</section>
    <section>${monthPicker(ui)}<ul>${habits.map(h => { const r = habitScore(data, h, month); return `<li class="row"><span class="name grow">${esc(h.name)}</span><span class="dim">${often(h)}</span><b>${r.hit}/${r.goal}</b></li>`; }).join('') || '<li class="dim">Nog geen habits.</li>'}</ul></section>
    <section><h2>Goals</h2>${goalList(ui, rows(data.goals).filter(g => g.member === person))}</section>
    <section><h2>Beste lifts</h2><ul>${best.map(l => `<li class="row"><span class="name grow">${esc(l.exercise)}</span><b>${nl(l.kg)} kg × ${+l.reps}</b></li>`).join('') || '<li class="dim">Nog geen lifts.</li>'}</ul></section>
    <section><h2>Sport en lichaam</h2><ul><li class="row"><span class="grow">Trainingen in ${monthName(month)}</span><b>${rows(data.workouts).filter(w => w.member === person && w.date.startsWith(month)).length}</b></li>${body}</ul></section></div>`;
}

function goalList(ui, goals, names) {
  if (!goals.length) return '<div class="empty"><p>Nog geen goals. Zet er een neer met een getal, dan zie je de voortgang groeien.</p></div>';
  goals.sort((a, b) => (goalShare(a) >= 1) - (goalShare(b) >= 1) || (a.due || '9').localeCompare(b.due || '9'));
  return `<ul>${goals.map(g => {
    const share = goalShare(g), left = g.due ? daysBetween(today(), g.due) : null, id = esc(g.id);
    const amount = g.target != null ? `${nl(g.current)} van ${nl(g.target)} ${esc(g.unit)}` : share ? 'gehaald' : 'nog bezig';
    const due = left == null || share >= 1 ? '' : left < 0 ? `, ${-left} dagen te laat` : left ? `, nog ${left} dagen` : ', vandaag';
    return `<li><div class="row"><span class="grow"><span class="name">${esc(g.title)}</span><br><span class="dim">${names ? esc(member(ui, g.member).name) + ', ' : ''}${amount}${due}</span></span><b>${Math.round(share * 100)}%</b>${g.member === ui.me ? `<button class="link" id="goal-${id}" data-a="form" data-v="goal" data-id="${id}">Bijwerken</button>` : ''}</div>${bar(share)}</li>`;
  }).join('')}</ul>`;
}
export const goalsView = ui => head('Goals', 'Waar je naartoe werkt') + `<div class="wrap"><section><div class="row"><div class="chips flat grow"><button id="goals-mine" data-a="mine" data-v="1" aria-pressed="${ui.mine}">Van mij</button><button id="goals-all" data-a="mine" aria-pressed="${!ui.mine}">Iedereen</button></div><button class="btn sm" id="new-goal" data-a="form" data-v="goal">Toevoegen</button></div>${goalList(ui, rows(ui.data.goals).filter(g => !ui.mine || g.member === ui.me), !ui.mine)}</section></div>`;

function liftsPart(ui) {
  const { data, me } = ui, lifts = rows(data.lifts);
  const exercises = [...new Map(lifts.map(l => [l.exercise.toLowerCase(), l.exercise]))].sort((a, b) => a[0].localeCompare(b[0]));
  const now = exercises.find(e => e[0] === ui.exercise) || exercises[0];
  const here = now ? lifts.filter(l => l.exercise.toLowerCase() === now[0]) : [];
  const rank = rows(data.members).map(m => here.filter(l => l.member === m.id).sort((a, b) => oneRepMax(b) - oneRepMax(a))[0]).filter(Boolean).sort((a, b) => oneRepMax(b) - oneRepMax(a));
  const mine = here.filter(l => l.member === me).sort((a, b) => b.date.localeCompare(a.date));
  return `<section><div class="row"><h2 class="grow">${now ? esc(now[1]) : 'Nog geen lifts'}</h2><button class="btn sm" id="new-lift" data-a="form" data-v="lift">PR loggen</button></div>
    ${now ? `<div class="chips">${exercises.map((e, i) => `<button id="ex-${i}" data-a="exercise" data-v="${esc(e[0])}" aria-pressed="${e === now}">${esc(e[1])}</button>`).join('')}</div>
    <ul>${rank.map(l => `<li><div class="row">${avatar(ui, l.member)}<span class="grow"><span class="name">${esc(member(ui, l.member).name)}</span><br><span class="dim">${nl(l.kg)} kg × ${+l.reps}, ${format(l.date, { day: 'numeric', month: 'short' })}</span></span><span class="num">${Math.round(oneRepMax(l))}<small> kg</small></span></div>${bar(oneRepMax(l) / oneRepMax(rank[0]))}</li>`).join('')}</ul>
    <p class="dim" style="margin-top:10px">Het grote getal is je geschatte 1RM: het gewicht dat je één keer zou kunnen tillen.</p>` : '<div class="empty"><p>Log je eerste lift, dan verschijnt hier de ranglijst.</p></div>'}</section>
    ${mine.length ? `<section><h2>Jouw geschiedenis</h2><ul>${mine.map(l => `<li class="row"><span class="grow">${format(l.date, { day: 'numeric', month: 'long', year: 'numeric' })}</span><b>${nl(l.kg)} kg × ${+l.reps}</b><button class="link" data-a="form" data-v="lift" data-id="${esc(l.id)}">Wijzig</button></li>`).join('')}</ul></section>` : ''}`;
}


const dateLong = d => format(d, { weekday: 'short', day: 'numeric', month: 'long' });
const edit = (kind, id) => `<button class="link" data-a="form" data-v="${kind}" data-id="${esc(id)}">Wijzig</button>`;
const byDate = list => list.sort((a, b) => a.date.localeCompare(b.date) || (a.at || 0) - (b.at || 0));

function weightChart(list, goal) {
  const values = [...list.map(w => w.kg), ...(goal ? [goal] : [])], low = Math.min(...values) - .5, high = Math.max(...values) + .5;
  const span = daysBetween(list[0].date, list.at(-1).date) || 1, y = kg => 100 - 100 * (kg - low) / (high - low);
  return `<div class="chart" role="img" aria-label="Gewicht van ${nl(list[0].kg)} naar ${nl(list.at(-1).kg)} kg"><svg viewBox="0 0 100 100" preserveAspectRatio="none">${goal ? `<path class="goal" d="M0 ${y(goal)}H100"/>` : ''}<path d="M${list.map(w => `${100 * daysBetween(list[0].date, w.date) / span} ${y(w.kg)}`).join('L')}"/></svg></div>
    <div class="row dim"><span class="grow">${format(list[0].date, { day: 'numeric', month: 'short' })}, ${nl(list[0].kg)} kg</span><span>${format(list.at(-1).date, { day: 'numeric', month: 'short' })}, ${nl(list.at(-1).kg)} kg</span></div>${goal ? '<p class="dim">De stippellijn is je doel.</p>' : ''}`;
}
function weightPart(ui) {
  const mine = byDate(rows(ui.data.weights).filter(w => w.member === ui.me)), goal = member(ui, ui.me).goalWeight, last = mine.at(-1);
  const recent = mine.filter(w => w.date >= addDays(today(), -120)), left = last && goal ? Math.abs(last.kg - goal) : null;
  return `<section><div class="row"><h2 class="grow">Lichaamsgewicht</h2><button class="btn sm" data-a="form" data-v="weight">Gewicht loggen</button></div>
    ${last ? `<div class="num big">${nl(last.kg)}<small> kg</small></div><p class="dim">${goal ? left < .05 ? 'Je doel is bereikt.' : `Nog ${nl(left)} kg tot je doel van ${nl(goal)} kg` : dateLong(last.date)}</p>${recent.length > 1 ? weightChart(recent, goal) : ''}` : '<div class="empty"><p>Log je gewicht een keer per week, dan zie je hier de lijn ontstaan.</p></div>'}
    <div class="chips"><button data-a="form" data-v="weightGoal">${goal ? 'Doelgewicht aanpassen' : 'Doelgewicht instellen'}</button></div></section>
    ${mine.length ? `<section><h2>Metingen</h2><ul>${mine.slice(-15).reverse().map(w => `<li class="row"><span class="grow">${dateLong(w.date)}</span><b>${nl(w.kg)} kg</b>${edit('weight', w.id)}</li>`).join('')}</ul></section>` : ''}${privacy(ui)}`;
}
function foodPart(ui) {
  const { data, me, day } = ui, { kcalGoal, proteinGoal } = member(ui, me), all = byDate(rows(data.food).filter(f => f.member === me)), list = all.filter(f => f.date === day);
  const sum = key => list.reduce((n, f) => n + (f[key] || 0), 0), kcal = sum('kcal'), protein = sum('protein');
  const often = [...new Map(all.map(f => [f.name.toLowerCase(), f])).values()].slice(-6).reverse();
  return `<section>${dayStrip(day)}</section><section><div class="row"><h2 class="grow">${day === today() ? 'Vandaag' : dateLong(day)}</h2><button class="btn sm" data-a="form" data-v="food">Eten toevoegen</button></div>
    <div class="num big">${nl(kcal)}<small> kcal</small></div>${kcalGoal ? `<p class="dim">${kcal <= kcalGoal ? `Nog ${nl(kcalGoal - kcal)} tot je doel van ${nl(kcalGoal)}` : `${nl(kcal - kcalGoal)} boven je doel van ${nl(kcalGoal)}`}</p>${bar(Math.min(1, kcal / kcalGoal))}` : ''}
    ${protein || proteinGoal ? `<p style="margin-top:14px"><b>${nl(protein)} g eiwit</b>${proteinGoal ? ` <span class="dim">van ${nl(proteinGoal)} g</span>` : ''}</p>${proteinGoal ? bar(Math.min(1, protein / proteinGoal)) : ''}` : ''}
    ${list.length ? `<ul style="margin-top:18px">${list.map(f => `<li class="row"><span class="name grow">${esc(f.name)}</span><span class="dim">${f.protein ? nl(f.protein) + ' g eiwit' : ''}</span><b>${nl(f.kcal)}</b>${edit('food', f.id)}</li>`).join('')}</ul>` : ''}
    <div class="chips"><button data-a="form" data-v="foodGoal">${kcalGoal || proteinGoal ? 'Dagdoel aanpassen' : 'Dagdoel instellen'}</button></div></section>
    ${often.length ? `<section><h2>Snel opnieuw</h2><div class="chips">${often.map(f => `<button data-a="again" data-id="${esc(f.id)}">${esc(f.name)}, ${nl(f.kcal)}</button>`).join('')}</div></section>` : ''}${privacy(ui)}`;
}
const privacy = ui => `<section><p class="dim">${member(ui, ui.me).share ? 'Je deelt je gewicht en dagtotaal met de groep.' : 'Gewicht en voeding zijn alleen voor jou.'}</p><button class="link" data-a="form" data-v="profile">Aanpassen</button></section>`;

const amount = w => [w.minutes ? `${nl(w.minutes)} min` : '', w.km ? `${nl(w.km)} km` : ''].filter(Boolean).join(', ');
function sportPart(ui) {
  const { data, me } = ui, month = today().slice(0, 7), all = byDate(rows(data.workouts)), now = all.filter(w => w.date.startsWith(month)), mine = all.filter(w => w.member === me).reverse();
  const rank = rows(data.members).map(m => { const list = now.filter(w => w.member === m.id); return { id: m.id, name: m.name, n: list.length, minutes: list.reduce((s, w) => s + (w.minutes || 0), 0) }; }).filter(m => m.n).sort((a, b) => b.n - a.n || b.minutes - a.minutes);
  return `<section><div class="row"><h2 class="grow">Trainingen in ${format(month + '-01', { month: 'long' })}</h2><button class="btn sm" data-a="form" data-v="workout">Loggen</button></div>
    ${rank.length ? `<ul>${rank.map(m => `<li><div class="row">${avatar(ui, m.id)}<span class="grow"><span class="name">${esc(m.name)}</span><br><span class="dim">${m.minutes ? `${nl(m.minutes / 60)} uur in totaal` : 'geen tijd gelogd'}</span></span><span class="num">${m.n}</span></div>${bar(m.n / rank[0].n)}</li>`).join('')}</ul>` : '<div class="empty"><p>Hardlopen, voetbal, een gymsessie: log hier elke training.</p></div>'}</section>
    ${mine.length ? `<section><h2>Jouw trainingen</h2><ul>${mine.slice(0, 20).map(w => `<li class="row"><span class="grow"><span class="name">${esc(w.sport)}</span><br><span class="dim">${dateLong(w.date)}</span></span><b>${amount(w)}</b>${edit('workout', w.id)}</li>`).join('')}</ul></section>` : ''}`;
}
export const gymView = ui => head('Gym', { lifts: "PR's per oefening", weight: 'Je gewicht en waar je heen wilt', food: 'Calorieën en eiwit per dag', sport: 'Alles wat je traint' }[ui.gym]) + `<div class="wrap"><div class="tabs">${[['lifts', "PR's"], ['weight', 'Gewicht'], ['food', 'Voeding'], ['sport', 'Sport']].map(([id, name]) => `<button id="gym-${id}" data-a="gym" data-v="${id}" aria-pressed="${ui.gym === id}">${name}</button>`).join('')}</div>${{ lifts: liftsPart, weight: weightPart, food: foodPart, sport: sportPart }[ui.gym](ui)}</div>`;

const ICONS = {
  today: '<circle cx="12" cy="12" r="9"/><path d="m8 12.500 3 3 5-6"/>',
  group: '<circle cx="9" cy="8" r="3.500"/><path d="M2.500 20c0-4 3-6 6.500-6s6.500 2 6.500 6M16 5a3.500 3.500 0 0 1 0 6.500M18 14.500c2.300.8 3.500 2.700 3.500 5.500"/>',
  goals: '<path d="M5 21V4h13l-3 4 3 4H5"/>',
  gym: '<path d="M2 12h20M6 6v12M18 6v12M9.500 8.500v7M14.500 8.500v7"/>',
};
export const tabs = tab => [['today', 'Vandaag'], ['group', 'Groep'], ['goals', 'Goals'], ['gym', 'Gym']].map(([id, name]) =>
  `<button id="tab-${id}" data-a="tab" data-v="${id}" ${tab === id ? 'aria-current="page"' : ''}><svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[id]}</svg>${name}</button>`).join('');
