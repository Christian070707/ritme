// Rekenregels zonder scherm of opslag. `data` is het hele databestand, zie store.js.
import { addDays, monthDays, today, weekday } from './dates.js';

export const rows = table => Object.entries(table).map(([id, row]) => ({ ...row, id }));
export const checkId = (habitId, day) => `${habitId}_${day}`;
export const isDone = (data, habit, day) => checkId(habit.id, day) in data.checks;
export const isActive = (habit, day) => habit.start <= day && (!habit.end || day < habit.end);
export const habitsOf = (data, member) =>
  rows(data.habits).filter(h => h.member === member).sort((a, b) => (a.at || 0) - (b.at || 0));

/**
 * Score van één habit in een maand.
 * goal  = hoe vaak je het had moeten doen tot nu toe (bij 4x per week: 4/7 van de dagen, naar beneden afgerond)
 * hit   = hoeveel daarvan gehaald is, nooit meer dan goal
 * Vandaag telt pas mee zodra je het afvinkt. Zo daalt je score niet terwijl de dag nog bezig is.
 */
export function habitScore(data, habit, month, now = today()) {
  let days = 0, done = 0;
  for (const day of monthDays(month)) {
    if (day > now) break;
    if (!isActive(habit, day)) continue;
    const ticked = isDone(data, habit, day);
    if (ticked) done++;
    if (ticked || day !== now) days++;
  }
  const goal = Math.floor(habit.freq * days / 7 + 1e-9) || (done ? 1 : 0);
  return { done, goal, hit: Math.min(done, goal) };
}

export function monthScore(data, member, month, now = today()) {
  let hit = 0, goal = 0;
  for (const habit of habitsOf(data, member)) {
    const s = habitScore(data, habit, month, now);
    hit += s.hit; goal += s.goal;
  }
  return { hit, goal, pct: goal ? Math.round(100 * hit / goal) : null };
}

export function weekCount(data, habit, day) {
  const monday = addDays(day, -weekday(day));
  return Array.from({ length: 7 }, (_, i) => isDone(data, habit, addDays(monday, i))).filter(Boolean).length;
}

/** Aandeel van de lopende habits dat op deze dag gedaan is, 0 tot 1. */
export function dayShare(data, habits, day) {
  const active = habits.filter(h => isActive(h, day));
  return active.length ? active.filter(h => isDone(data, h, day)).length / active.length : 0;
}

/** Geschatte 1RM (gewicht dat je één keer kunt tillen) volgens Epley. */
export const oneRepMax = lift => lift.reps > 1 ? lift.kg * (1 + lift.reps / 30) : lift.kg;

export function goalShare(goal) {
  if (goal.target == null) return goal.done ? 1 : 0;
  if (goal.target === goal.from) return goal.current === goal.target ? 1 : 0;
  return Math.max(0, Math.min(1, (goal.current - goal.from) / (goal.target - goal.from)));
}
