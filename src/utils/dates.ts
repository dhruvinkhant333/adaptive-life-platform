const pad = (n: number) => String(n).padStart(2, '0');
export const toDateKey = (d: Date | number = new Date()): string => {
  const x = new Date(d);
  return `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}`;
};
export const addDays = (key: string, n: number): string => {
  const [y, m, d] = key.split('-').map(Number);
  return toDateKey(new Date(y, m - 1, d + n));
};
/** Monday of the week containing d. */
export const weekStartKey = (d: Date | number = new Date()): string => {
  const x = new Date(d);
  return addDays(toDateKey(x), -((x.getDay() + 6) % 7));
};
/** Monday of the week containing a validated date-only key, independent of local timezone. */
export const weekStartDateKey = (key: string): string => {
  const [year, month, day] = key.split('-').map(Number);
  const date = new Date(0);
  date.setUTCHours(0, 0, 0, 0);
  date.setUTCFullYear(year, month - 1, day);
  const weekday = date.getUTCDay();
  return addDays(key, -((weekday + 6) % 7));
};
/** Monday-first grid start for the month containing a date-only key. */
export const monthGridStartKey = (key: string): string => {
  const firstOfMonth = `${key.slice(0, 7)}-01`;
  return weekStartDateKey(firstOfMonth);
};
