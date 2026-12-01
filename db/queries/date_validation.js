export function dateNumber(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
      value.startsWith('0000-')) {
    throw new Error("Invalid date");
  }
  const time = Date.parse(value + 'T00:00:00Z');
  if (!Number.isFinite(time) || new Date(time).toISOString().slice(0, 10) !== value) {
    throw new Error("Invalid date");
  }
  return time;
}

export function validateDateRange(from_date, to_date) {
  let from, to;
  try {
    from = dateNumber(from_date);
    to = dateNumber(to_date);
  } catch {
    throw new Error("Invalid date range");
  }
  if (from > to) {
    throw new Error("Invalid date range");
  }
}
