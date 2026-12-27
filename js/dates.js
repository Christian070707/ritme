// Alle datums zijn lokale 'JJJJ-MM-DD'-teksten, maanden zijn 'JJJJ-MM'.
const pad = n => String(n).padStart(2, '0');
export const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const today = () => iso(new Date());
export const parse = s => new Date(s + 'T12:00');
export const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return iso(d); };
export const addMonths = (m, n) => { const d = parse(m + '-01'); d.setMonth(d.getMonth() + n); return iso(d).slice(0, 7); };
export const monthLength = m => new Date(+m.slice(0, 4), +m.slice(5), 0).getDate();
export const monthDays = m => Array.from({ length: monthLength(m) }, (_, i) => `${m}-${pad(i + 1)}`);
export const weekday = s => (parse(s).getDay() + 6) % 7; // maandag = 0
export const format = (s, options) => parse(s).toLocaleDateString('nl-NL', options);
export const monthName = m => format(m + '-01', { month: 'long', year: 'numeric' });
export const daysBetween = (a, b) => Math.round((parse(b) - parse(a)) / 864e5);
