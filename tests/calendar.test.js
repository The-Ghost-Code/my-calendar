import assert from "node:assert/strict";
import test from "node:test";
import { calendarLink, eventsForDate, readProjection } from "../calendar-v1.js";
import { isDate, shift, todayIn, wallInstant, weekStart } from "../dates.js";
import { companionFixtures } from "../fixtures.js";
import { FAMILY_STORAGE_KEY, readFamilyEvents, updateFamilyEvents } from "../storage.js";

const zone = "America/New_York";
const sourceUrl = "https://example.com/items/123";
const timed = {
  id: "123", sourceApp: "my-kitchen", title: "Dinner", sourceUrl,
  kind: "timed", start: "2026-01-01T04:30:00Z", end: "2026-01-01T05:00:00Z", timeZone: zone,
};
const allDay = {
  id: "123", sourceApp: "my-lists", title: "Chore", sourceUrl,
  kind: "all-day", date: "2025-12-31",
};

test("civil dates survive leap days, year changes and Monday-based week changes", () => {
  assert.equal(isDate("2026-02-29"), false);
  assert.equal(isDate("2028-02-29"), true);
  assert.equal(shift("2028-02-28", 2), "2028-03-01");
  assert.equal(shift("2025-12-31", 1), "2026-01-01");
  assert.equal(weekStart("2026-01-04"), "2025-12-29");
  assert.equal(weekStart("2026-01-05"), "2026-01-05");
});

test("today uses the household zone and all-day dates remain fixed", () => {
  const now = new Date("2026-01-01T04:59:59Z");
  assert.equal(todayIn(zone, now), "2025-12-31");
  assert.equal(todayIn("Pacific/Auckland", now), "2026-01-01");
  assert.deepEqual(eventsForDate([allDay], "2025-12-31", "Pacific/Auckland"), [allDay]);
});

test("timed events are selected by local overlap with an exclusive end", () => {
  assert.deepEqual(eventsForDate([timed, allDay], "2025-12-31", zone), [allDay, timed]);
  assert.deepEqual(eventsForDate([timed, allDay], "2026-01-01", zone), []);
  assert.deepEqual(eventsForDate([timed], "2026-01-01", "Asia/Kolkata"), [timed]);
  const longer = { ...timed, end: "2026-01-01T05:00:00.001Z" };
  assert.deepEqual(eventsForDate([longer], "2026-01-01", zone), [longer]);
});

test("wall-clock conversion rejects DST gaps and preserves an existing repeated time", () => {
  assert.throws(() => wallInstant("2026-03-08", "02:30", zone), /does not exist/);
  assert.equal(wallInstant("2026-03-08", "03:30", zone), "2026-03-08T07:30:00.000Z");
  assert.equal(wallInstant("2026-11-01", "01:30", zone), "2026-11-01T05:30:00.000Z");
  assert.equal(wallInstant("2026-11-01", "01:30", zone, "2026-11-01T06:30:00.000Z"), "2026-11-01T06:30:00.000Z");
  assert.equal(wallInstant("2026-08-16", "18:15", "Asia/Kathmandu"), "2026-08-16T12:30:00.000Z");
});

test("v1 accepts distinct source IDs and rejects broken or unsafe projections", () => {
  assert.equal(readProjection({ version: 1, items: [timed, allDay] }).items.length, 2);
  assert.equal(readProjection(companionFixtures("2026-12-21", zone)).items.length, 6);
  for (const payload of [
    { version: 2, items: [timed] },
    { version: 1, items: [timed, timed] },
    ...[
      { ...timed, timeZone: "+05:30" },
      { ...timed, timeZone: "Atlantis/Unknown" },
      { ...timed, end: timed.start },
      { ...timed, start: "2026-02-29T04:30:00Z" },
      { ...timed, sourceUrl: "javascript:alert(1)" },
      { ...timed, sourceUrl: "https://user:secret@example.com/" },
      { ...allDay, date: "2026-04-31" },
      { ...allDay, timeZone: zone },
    ].map((item) => ({ version: 1, items: [item] })),
  ]) {
    assert.throws(() => readProjection(payload), TypeError);
  }
});

test("categories round-trip in both event kinds and remain optional", () => {
  const items = [timed, allDay].map(item => ({ ...item, category: "  School  " }));
  assert.deepEqual(readProjection({ version: 1, items }).items.map(item => item.category), ["School", "School"]);
  assert.equal(readProjection({ version: 1, items: [allDay] }).items[0].category, undefined);
  for (const category of [" ", "x".repeat(41), 42]) {
    assert.throws(() => readProjection({ version: 1, items: [{ ...allDay, category }] }), /Invalid category/);
  }
});

test("calendar links preserve the deployment path and selected date", () => {
  assert.equal(
    calendarLink("https://example.com/calendar/?event=123", "2026-01-01", "week"),
    "https://example.com/calendar/?date=2026-01-01&view=week",
  );
});

test("the local store only writes family events and keeps a saved empty calendar", async () => {
  const values = new Map();
  const storage = { getItem: (key) => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) };
  const base = "https://example.com/calendar/";
  assert.equal(readFamilyEvents(storage, base), null);
  await assert.rejects(updateFamilyEvents(storage, base, () => [timed]), /Only family events/);
  assert.equal(values.has(FAMILY_STORAGE_KEY), false);
  await updateFamilyEvents(storage, base, () => [{ ...allDay, sourceApp: "my-calendar" }]);
  assert.equal(readFamilyEvents(storage, base)[0].sourceUrl, base + "?event=123");
  await updateFamilyEvents(storage, base, () => []);
  assert.deepEqual(readFamilyEvents(storage, base), []);
});
