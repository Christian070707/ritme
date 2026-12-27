// Verzonnen groep, elke keer hetzelfde, met datums rond vandaag.
import { addDays, addMonths, today } from './dates.js';
import { checkId } from './score.js';
import { emptyData } from './store.js';

export function demoData() {
  const data = emptyData(), now = today(), start = addMonths(now.slice(0, 7), -2) + '-01';
  let seed = 7;
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  for (let i = 0; i < 9; i++) random();
  const people = [['Sam', .86, 10], ['Daan', .94, 0], ['Milan', .74, 15], ['Noah', .62, -5], ['Lars', .81, 5], ['Jesse', .48, 20]];
  const habits = [['Lezen', 7], ['Mediteren of bidden', 7], ['Gratitude', 7], ['Gym', 4]];
  const lifts = [['Bench press', 70], ['Squat', 95], ['Deadlift', 120]];
  people.forEach(([name, drive, extra], i) => {
    const member = 'p' + i;
    data.members[member] = { name, color: i };
    habits.slice(0, i % 2 ? 3 : 4).forEach(([title, freq], j) => {
      const id = `${member}h${j}`;
      data.habits[id] = { member, name: title, freq, start, at: j };
      for (let k = 0, day = now; day >= start; day = addDays(now, -++k))
        if (random() < drive * Math.min(1, freq / 7 + .05) - (k > 31 ? .06 : 0) && (k || j < 2)) data.checks[checkId(id, day)] = { habit: id, day };
    });
    lifts.forEach(([exercise, kg], j) => [24, 3].forEach((ago, z) => {
      data.lifts[`${member}l${j}${z}`] = { member, exercise, kg: kg + extra + z * 2.5, reps: [1, 3, 5][(i + j) % 3], date: addDays(now, -ago - i), at: z && !j ? Date.now() - (ago + i) * 864e5 : 0 };
    }));
  });
  people.forEach((_, i) => ['Gym', 'Hardlopen', 'Voetbal', 'Gym', 'Gym', 'Fietsen'].slice(0, 6 - i % 4).forEach((sport, j) => {
    data.workouts[`w${i}${j}`] = { member: 'p' + i, sport, minutes: 40 + 10 * ((i + j) % 5), km: sport === 'Hardlopen' ? 6 + i : sport === 'Fietsen' ? 25 : 0, date: addDays(now, -j * 3 - i), at: 0 };
  }));
  [78.4, 78.1, 78.3, 77.6, 77.2, 77.3, 76.8, 76.5].forEach((kg, i) => { data.weights['g' + i] = { member: 'p0', kg, date: addDays(now, -(7 - i) * 7) }; });
  Object.assign(data.members.p0, { goalWeight: 75, kcalGoal: 2600, proteinGoal: 150 });
  Object.assign(data.members.p1, { share: true, goalWeight: 85 }); data.weights.d = { member: 'p1', kg: 82.5, date: now };
  [['Havermout met banaan', 520, 22], ['Kip met rijst', 740, 55], ['Kwark', 210, 30]].forEach(([name, kcal, protein], i) => { data.food['f' + i] = { member: 'p0', name, kcal, protein, date: now, at: i }; });
  data.goals = {
    g1: { member: 'p0', title: '100 kg bankdrukken', target: 100, unit: 'kg', from: 70, current: 82.5, due: addDays(now, 90) },
    g2: { member: 'p0', title: 'Boeken lezen', target: 12, unit: 'boeken', from: 0, current: 7, due: addDays(now, 120) },
    g3: { member: 'p1', title: 'Halve marathon', target: 21.1, unit: 'km', from: 5, current: 14, due: addDays(now, 60) },
    g4: { member: 'p3', title: 'Afvallen naar 80 kg', target: 80, unit: 'kg', from: 88, current: 85, due: addDays(now, 45) },
  };
  data.pushes = {
    a: { from: 'p1', to: 'p0', text: 'De gym wacht', at: Date.now() - 36e5 },
    b: { from: 'p0', to: 'p5', text: 'Doe het vandaag nog', at: Date.now() - 9e6 },
  };
  return { me: 'p0', data };
}
