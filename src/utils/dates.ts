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
