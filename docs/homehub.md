# HomeHub Today integration

HomeHub can add a family schedule card to its Today screen using the v1 projection and the same household time zone as My Calendar. Keep the Calendar repository independently deployed. Pin the v1 reader `calendar-v1.js` and its `dates.js` dependency to the same release when importing them into HomeHub.

1. Obtain the household's family-event snapshot from the Calendar-owned read source. For a same-origin local demo only, `readFamilyEvents(localStorage, calendarBaseUrl)` from `storage.js` can read the existing local store. It returns `null` until My Calendar initializes on that origin. A different origin or browser profile has separate storage.
2. Optionally merge the companion snapshots using the `(sourceApp, id)` pair to deduplicate. If HomeHub already shows meals or workouts elsewhere on Today, pass only the family snapshot to the schedule card.
3. Use the shared household zone to find Today's date and the overlapping items. Recompute the date at local midnight or when the screen regains focus. Render titles as text.
4. Link the card to `?date=YYYY-MM-DD&view=day` on My Calendar. For another selected date, pass that date to the same link helper. A row can link directly to its `sourceUrl`. Use `view=week` when the destination should open the week containing the selected date.

```js
import { calendarLink, eventsForDate, readProjection } from "./calendar-v1.js";
import { todayIn } from "./dates.js";

function todayCalendar(payload, calendarBaseUrl, householdZone, selectedDate) {
  const { items } = readProjection(payload);
  const today = todayIn(householdZone);
  return {
    date: today,
    events: eventsForDate(items, today, householdZone),
    todayUrl: calendarLink(calendarBaseUrl, today),
    selectedDateUrl: calendarLink(calendarBaseUrl, selectedDate ?? today),
  };
}
```

Use an absolute deployment URL that includes the app's base path, such as `https://family.example.com/calendar/`. An owned event's source URL uses `?event=<id>`; My Calendar finds the event's current date before opening its editor. For shared rollout, connect both screens to the same authorized household read model and keep mutation ownership with each source app. This repository contains a local preview and the projection reader. HomeHub and Firebase changes belong to the shared rollout.
