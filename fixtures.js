import { FAMILY_SOURCE, SCHEMA_VERSION, eventLink } from "./calendar-v1.js";
import { shift, wallInstant } from "./dates.js";

function allDay(sourceApp, id, title, date, sourceUrl) {
  return { id, sourceApp, title, sourceUrl, kind: "all-day", date };
}

function timed(sourceApp, id, title, date, begin, finish, timeZone, sourceUrl) {
  return {
    id, sourceApp, title, sourceUrl, kind: "timed", timeZone,
    start: wallInstant(date, begin, timeZone),
    end: wallInstant(date, finish, timeZone),
  };
}

export function familyFixtures(date, zone, baseUrl) {
  const familyAllDay = (id, title, day) => allDay(FAMILY_SOURCE, id, title, day, eventLink(baseUrl, id));
  const familyTimed = (id, title, day, start, end) =>
    timed(FAMILY_SOURCE, id, title, day, start, end, zone, eventLink(baseUrl, id));
  return [
    familyAllDay("demo-library", "Library books due", date),
    familyTimed("demo-school", "School drop-off", date, "08:15", "08:35"),
    familyTimed("demo-swim", "Swim practice", date, "16:00", "17:00"),
    familyTimed("demo-park", "Park with friends", shift(date, 2), "10:00", "11:30"),
    familyAllDay("demo-birthday", "Grandma’s birthday", shift(date, 4)),
  ];
}

export function companionFixtures(date, zone) {
  const kitchen = "https://the-ghost-code.github.io/my-kitchen/";
  const lists = "https://the-ghost-code.github.io/my-lists/";
  const fitness = "https://the-ghost-code.github.io/my-fitness/";
  return {
    version: SCHEMA_VERSION,
    items: [
      allDay("my-lists", "demo-plants", "Water the plants", date, lists),
      timed("my-fitness", "demo-shared-workout", "Morning workout", date, "10:30", "11:15", zone, fitness),
      timed("my-kitchen", "demo-dinner", "Dinner · Lemon chicken", date, "18:00", "19:00", zone, kitchen),
      allDay("my-lists", "demo-recycling", "Take out recycling", shift(date, 1), lists),
      timed("my-kitchen", "demo-pasta", "Dinner · Tomato pasta", shift(date, 1), "18:00", "19:00", zone, kitchen),
      timed("my-fitness", "demo-shared-weekend-workout", "Workout", shift(date, 3), "09:00", "09:45", zone, fitness),
    ],
  };
}
