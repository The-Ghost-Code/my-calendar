const datePattern = /^\d{4}-\d{2}-\d{2}$/;
const timePattern = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
const instantPattern = /^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d{3})?Z$/;

export const deviceZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;
const formatterCache = new Map();

export function isDate(value) {
  if (typeof value !== "string" || !datePattern.test(value)) return false;
  const date = new Date(value + "T00:00:00Z");
  return !Number.isNaN(+date) && date.toISOString().slice(0, 10) === value;
}

export function isInstant(value) {
  return typeof value === "string" && instantPattern.test(value) && isDate(value.slice(0, 10));
}

export function isZone(value) {
  if (typeof value !== "string" || !/^[a-z][a-z0-9_+/-]*$/i.test(value)) return false;
  try {
    new Intl.DateTimeFormat("en", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

function wallParts(date, zone) {
  if (!formatterCache.has(zone)) {
    formatterCache.set(zone, new Intl.DateTimeFormat("en-CA", {
      calendar: "iso8601", numberingSystem: "latn", timeZone: zone,
      year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
    }));
  }
  return Object.fromEntries(formatterCache.get(zone).formatToParts(date)
    .filter(({ type }) => type !== "literal")
    .map(({ type, value }) => [type, value]));
}

export function wallFields(date, zone) {
  const { year, month, day, hour, minute } = wallParts(new Date(date), zone);
  return { date: year.padStart(4, "0") + "-" + month + "-" + day, time: hour + ":" + minute };
}

export const todayIn = (zone, now = new Date()) => wallFields(now, zone).date;

export function shift(date, days) {
  const cursor = new Date(date + "T12:00:00Z");
  cursor.setUTCDate(cursor.getUTCDate() + days);
  return cursor.toISOString().split("T")[0];
}

export function weekStart(date) {
  const weekday = new Date(date + "T12:00:00Z").getUTCDay();
  return shift(date, -((weekday + 6) % 7));
}

export function monthShift(month, amount) {
  const cursor = new Date(month + "-01T12:00:00Z");
  cursor.setUTCMonth(cursor.getUTCMonth() + amount);
  return cursor.toISOString().slice(0, 7);
}

export function formatDate(date, options) {
  return new Intl.DateTimeFormat(undefined, { ...options, timeZone: "UTC" })
    .format(new Date(date + "T12:00:00Z"));
}

function timeFormatter(zone) {
  return new Intl.DateTimeFormat(undefined, {
    hour: "numeric", minute: "2-digit", timeZone: zone,
  });
}

export function formatTime(instant, zone) {
  return timeFormatter(zone).format(new Date(instant));
}

export function formatTimeRange(start, end, zone) {
  return timeFormatter(zone).formatRange(new Date(start), new Date(end));
}

export function wallInstant(date, time, zone, original) {
  if (!isDate(date) || !timePattern.test(time) || !isZone(zone)) {
    throw new Error("Enter a valid date and time.");
  }
  if (original) {
    const fields = wallFields(original, zone);
    if (fields.date === date && fields.time === time) return original;
  }

  // Sample both sides of a transition to collect candidate offsets, then
  // round-trip each candidate to reject nonexistent wall times.
  const target = Date.parse(date + "T" + time + ":00Z");
  const offsets = new Set();
  for (const hours of [-48, -24, -12, 0, 12, 24, 48]) {
    const sample = target + hours * 3_600_000;
    const parts = wallParts(new Date(sample), zone);
    const wall = parts.year.padStart(4, "0") + "-" + parts.month + "-" + parts.day +
      "T" + parts.hour + ":" + parts.minute + ":" + parts.second + "Z";
    offsets.add(Date.parse(wall) - sample);
  }
  const matches = [...offsets].map((offset) => target - offset).filter((candidate) => {
    const fields = wallFields(candidate, zone);
    return fields.date === date && fields.time === time;
  });
  if (!matches.length) throw new Error("That time does not exist in " + zone + ". Choose another time.");
  return new Date(Math.min(...matches)).toISOString();
}
