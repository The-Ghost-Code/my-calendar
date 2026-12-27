# My Calendar

A standalone family calendar with day, week, and month views for phones and kitchen touchscreens. Add, edit, and remove timed and all-day family events. The date strip, month picker, and **Today** button navigate the schedule. Calendar filters show or hide individual sources. Each colored dot marks a source on that date. Tap a month date to open the full day. Choose a category or add a custom one when editing a family event. Custom categories are available while an event uses them.

## Run locally

Install Node.js 22 or later, then run:

```sh
npm start
```

Open [My Calendar](http://127.0.0.1:4176/). The app also runs on static hosting from the repository root. For access from a separate phone or touchscreen, serve the static files on a host reachable from that device. Writes and timezone preferences live in each browser profile and origin. A fresh profile starts with fictional events anchored to its first open date. You can edit or remove the seeded family events.

The household time zone defaults to the device zone and can be changed from the top bar. Timed events display in the household zone and open for editing in the zone in which they were saved. All-day events stay on their assigned dates. Use separate start and end dates for overnight events.

My Calendar shows scheduled personal lists and explicitly dated chores from My Lists on the same origin and browser profile. Each scheduled list appears once per matching day. Dated parent chores show the assignee’s name and open the assigned chore in My Lists. Open the event to check off that day’s list in My Lists. A fresh browser starts with sample companion events. Kitchen meals and Fitness workouts use samples in the standalone preview. A configured feed replaces the local companion projection.

## Integration

- [Calendar item format and feed configuration](docs/calendar-v1.md)
- [HomeHub Today integration and selected-date links](docs/homehub.md)

Shared Firebase integration is deferred to the shared rollout. This version needs no Firebase project, account, or credentials.

## Verification

```sh
npm test
npm install --no-save --package-lock=false playwright
npx playwright install chromium
npm run test:browser
```

The browser test uses touch input with viewport sizes of 390 × 844 and 1024 × 600. Set `CALENDAR_BROWSER=msedge` to use installed Edge or `PLAYWRIGHT_MODULE` to use an existing Playwright installation's absolute `index.mjs` path. Set `CALENDAR_SCREENSHOTS=test-results` to save verification screenshots. The tests exercise a local browser and fictional data.
