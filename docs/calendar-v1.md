# Calendar projection v1

The projection is a read-only snapshot from source apps. Each snapshot is a JSON object with `version: 1` and an `items` array. Source apps retain ownership of their records. My Calendar stores its own manually entered entries separately and merges the two sets when displaying the schedule.

```json
{
  "version": 1,
  "items": [
    {
      "id": "chore-042",
      "sourceApp": "my-lists",
      "title": "Take out recycling",
      "kind": "all-day",
      "date": "2026-12-21",
      "sourceUrl": "https://lists.example.com/items/chore-042"
    },
    {
      "id": "meal-019",
      "sourceApp": "my-kitchen",
      "title": "Dinner · Lemon chicken",
      "kind": "timed",
      "start": "2026-12-22T00:00:00Z",
      "end": "2026-12-22T01:00:00Z",
      "timeZone": "America/Chicago",
      "sourceUrl": "https://kitchen.example.com/plan/meal-019"
    },
    {
      "id": "workout-018",
      "sourceApp": "my-fitness",
      "title": "Workout",
      "kind": "timed",
      "start": "2026-12-21T15:30:00Z",
      "end": "2026-12-21T16:15:00Z",
      "timeZone": "America/Chicago",
      "sourceUrl": "https://fitness.example.com/schedule/workout-018"
    }
  ]
}
```

| Field | Rules |
| --- | --- |
| `id`, `sourceApp` | Each is 1–128 ASCII letters, digits, dots, underscores or hyphens and begins with a letter or digit. The pair identifies one dated occurrence. Preserve it when editing or rescheduling. Omit a removed occurrence from the next snapshot. The `my-calendar` source is reserved for family events. |
| `title` | Nonblank text, up to 120 characters. |
| `category` | Optional event label, up to 40 characters of nonblank text. The reader trims whitespace. Consumers can group or display it independently of the source app. |
| `sourceUrl` | Absolute HTTPS or HTTP URL without embedded credentials. Provide a source-owned deep link to the record or occurrence. The app opens this URL when the user selects an external item. |
| `kind: "all-day"`, `date` | Use a valid civil date in `YYYY-MM-DD` format. Omit `start`, `end`, and `timeZone`. |
| `kind: "timed"`, `start`, `end`, `timeZone` | Use UTC timestamps with seconds and optional three-digit milliseconds, ending in `Z`. The end is exclusive and must be later than the start. Include the original named IANA time zone. Omit `date`. |

Consumers reject unsupported versions, duplicate identifiers, and invalid records. Additional fields in v1 records are ignored by the reader. Changes to required fields or their meaning need a new version. An event appears on each household date it overlaps. An event ending exactly at local midnight stays off the following day. All-day dates are independent of time zones. For new input in a repeated daylight-saving hour, My Calendar uses the earlier instant. Editing an unchanged wall time preserves its original instant. A skipped wall time is rejected with a message.

## Serving a snapshot

Set `projectionUrl` in `config.js` to an HTTP(S) JSON endpoint. Serve the feed on the same origin or configure the feed origin to allow requests from the calendar origin. My Calendar fetches and validates it on page load. It replaces the companion fixtures when configured. A failed fetch or invalid feed shows an error while family events remain available. The included server serves the app shell. Use a separate endpoint or your static host for the feed itself.

Publish workout times only when the owner has opted in to calendar sharing. A projected workout needs only its schedule, source link, stable ID, and a generic title. Keep fitness history, metrics, notes, and other private details in My Fitness. The sample data represents already-shared workouts.
