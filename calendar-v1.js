import { deviceZone, isDate, isInstant, isZone, wallFields } from "./dates.js";

export const SCHEMA_VERSION = 1;
export const FAMILY_SOURCE = "my-calendar";
const identifier = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,127}$/;

function requireValue(condition, message) {
  if (!condition) throw new TypeError(message);
}

export function itemKey(item) {
  return item.sourceApp + ":" + item.id;
}

export function validateItem(item) {
  requireValue(item && typeof item === "object", "Expected a calendar item.");
  const { id, sourceApp, title, sourceUrl, kind, date, start, end, timeZone } = item;
  requireValue(typeof id === "string" && identifier.test(id), "Invalid item ID.");
  requireValue(typeof sourceApp === "string" && identifier.test(sourceApp), "Invalid source app.");
  requireValue(typeof title === "string" && title.trim() && title.length <= 120, "Invalid event title.");
  const { category } = item;
  requireValue(category === undefined || (typeof category === "string" && category.trim() && category.length <= 40), "Invalid category.");
  const metadata = category === undefined ? {} : { category: category.trim() };
  requireValue(typeof sourceUrl === "string" && URL.canParse(sourceUrl)
    && ["http:", "https:"].includes(new URL(sourceUrl).protocol)
    && !new URL(sourceUrl).username && !new URL(sourceUrl).password, "Invalid source link.");
  requireValue(kind === "all-day" || kind === "timed", "Unknown event kind.");
  if (kind === "all-day") {
    requireValue(isDate(date), "Invalid all-day date.");
    requireValue(start === undefined && end === undefined && timeZone === undefined, "Unexpected timed fields.");
    return { id, sourceApp, title, sourceUrl, kind, date, ...metadata };
  }
  requireValue(date === undefined, "Unexpected all-day date.");
  requireValue(isInstant(start) && isInstant(end) && Date.parse(end) > Date.parse(start), "End must be after start.");
  requireValue(isZone(timeZone), "Invalid event time zone.");
  return { id, sourceApp, title, sourceUrl, kind, start, end, timeZone, ...metadata };
}

export function readProjection(payload) {
  requireValue(payload?.version === SCHEMA_VERSION && Array.isArray(payload.items), "Unsupported calendar feed.");
  const items = payload.items.map(validateItem);
  requireValue(new Set(items.map(itemKey)).size === items.length, "Duplicate calendar item ID.");
  return { version: SCHEMA_VERSION, items };
}

export function calendarLink(baseUrl, date, view = "day") {
  requireValue(isDate(date), "Invalid calendar date.");
  const url = new URL(baseUrl);
  url.searchParams.delete("event");
  url.searchParams.set("date", date);
  url.searchParams.set("view", ["week", "month"].includes(view) ? view : "day");
  return url.href;
}

export function eventLink(baseUrl, id) {
  const url = new URL(baseUrl);
  url.search = "";
  url.hash = "";
  url.searchParams.set("event", id);
  return url.href;
}

export function eventsForDate(items, date, timeZone = deviceZone()) {
  requireValue(isDate(date) && isZone(timeZone), "Invalid calendar date or time zone.");
  return items.filter((item) => {
    if (item.kind === "all-day") return item.date === date;
    const firstDay = wallFields(item.start, timeZone).date;
    const lastDay = wallFields(Date.parse(item.end) - 1, timeZone).date;
    return firstDay <= date && date <= lastDay;
  }).sort((a, b) => {
    if (a.kind !== b.kind) return a.kind === "all-day" ? -1 : 1;
    const timeOrder = a.kind === "timed" ? Date.parse(a.start) - Date.parse(b.start) : 0;
    return timeOrder || a.title.localeCompare(b.title) || itemKey(a).localeCompare(itemKey(b));
  });
}
