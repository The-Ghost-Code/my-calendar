import { FAMILY_SOURCE, SCHEMA_VERSION, eventLink, readProjection } from "./calendar-v1.js";

export const FAMILY_STORAGE_KEY = "my-calendar:family:v1";
const FAMILY_LOCK = "my-calendar:family";

export function readFamilyEvents(storage, baseUrl) {
  const raw = storage.getItem(FAMILY_STORAGE_KEY);
  if (raw === null) return null;
  const items = readProjection(JSON.parse(raw)).items;
  if (items.some((item) => item.sourceApp !== FAMILY_SOURCE)) {
    throw new Error("The family-event store contains an unexpected source.");
  }
  return items.map((item) => ({ ...item, sourceUrl: eventLink(baseUrl, item.id) }));
}

export async function updateFamilyEvents(storage, baseUrl, update, locks = globalThis.window?.navigator.locks) {
  const write = () => {
    const current = readFamilyEvents(storage, baseUrl);
    const next = readProjection({ version: SCHEMA_VERSION, items: update(current) });
    if (next.items.some((item) => item.sourceApp !== FAMILY_SOURCE)) {
      throw new Error("Only family events can be saved here.");
    }
    storage.setItem(FAMILY_STORAGE_KEY, JSON.stringify(next));
    return next.items;
  };
  return locks ? locks.request(FAMILY_LOCK, write) : write();
}
