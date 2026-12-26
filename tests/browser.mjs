import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdir } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { createCalendarServer } from "../server.js";

const playwright = process.env.PLAYWRIGHT_MODULE
  ? await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE).href)
  : await import("playwright");
const server = createCalendarServer().listen(0, "127.0.0.1");
await once(server, "listening");
const base = "http://127.0.0.1:" + server.address().port + "/";
let browser;
try {
  browser = await playwright.chromium.launch({ channel: process.env.CALENDAR_BROWSER || undefined });
  for (const size of [{ width: 390, height: 844, touch: true }, { width: 1024, height: 600, touch: true }]) {
    const { width, height, touch } = size;
    const context = await browser.newContext({
      viewport: { width, height }, hasTouch: touch, isMobile: width < 500, timezoneId: "UTC",
    });
    const page = await context.newPage();
    await page.clock.setFixedTime(new Date("2026-12-21T17:00:00Z"));
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto(base);
    await page.getByRole("button", { name: "Edit School drop-off" }).waitFor();
    await page.getByRole("link", { name: "Open in My Kitchen: Dinner · Lemon chicken", exact: true }).waitFor();
    assert.equal(await page.getByRole("link", { name: /Open in My Lists: Water the plants/ }).count(), 1);
    assert.equal(await page.getByRole("link", { name: /Open in My Fitness: Morning workout/ }).count(), 1);
    await assertNoHorizontalScroll(page);
    await capture(page, width + "-day");

    const kitchen = page.getByRole("link", { name: /Open in My Kitchen: Dinner/ });
    const kitchenUrl = await kitchen.getAttribute("href");
    await context.route(kitchenUrl, (route) => route.fulfill({ body: "Fixture source" }));
    const popupPromise = page.waitForEvent("popup");
    await kitchen.tap();
    const popup = await popupPromise;
    await popup.getByText("Fixture source").waitFor();
    assert.equal(popup.url(), kitchenUrl);
    await popup.close();

    await page.getByRole("button", { name: "Month", exact: true }).tap();
    const busy = page.locator('.month-day[data-value="2026-12-21"]');
    await busy.waitFor();
    assert.equal(await busy.locator(".source-dot").count(), 4);
    assert.equal(await page.locator('.month-day[data-value="2026-12-26"] .source-dot').count(), 0);
    await assertNoHorizontalScroll(page);
    await capture(page, width + "-month");
    await page.locator('[data-action="source"][data-value="my-lists"]').tap();
    assert.equal(await busy.locator(".lists").count(), 0);
    await page.locator('[data-action="source"][data-value="my-lists"]').tap();
    await page.locator('.month-day[data-value="2026-12-22"]').tap();
    await page.getByText("Take out recycling").waitFor();
    await page.getByRole("button", { name: "Today", exact: true }).tap();
    await page.getByRole("button", { name: "Week", exact: true }).tap();
    await page.getByRole("heading", { name: "Dec 21 – Dec 27, 2026" }).waitFor();
    await assertNoHorizontalScroll(page);
    await capture(page, width + "-week");
    await page.getByRole("button", { name: "Open Tuesday, December 22" }).tap();
    assert.match(page.url(), /date=2026-12-22&view=day/);
    await page.goBack();
    await page.getByRole("heading", { name: "Dec 21 – Dec 27, 2026" }).waitFor();
    await page.goto(base + "?date=2026-12-21&view=day");

    await page.getByRole("button", { name: "Add event", exact: true }).tap();
    const editor = page.getByRole("dialog", { name: "Add event" });
    await editor.waitFor();
    assert.equal(await page.getByRole("textbox", { name: "Event title" }).evaluate((node) => node === document.activeElement), true);
    await editor.getByLabel("Event title").fill("QA overnight");
    await editor.getByLabel("Category (optional)").selectOption({ label: "Add a category…" });
    await editor.getByLabel("New category").fill("Music lessons");
    await editor.getByLabel("Start time").fill("23:45");
    await editor.getByLabel("End time").fill("00:15");
    await editor.getByRole("button", { name: "Save event" }).tap();
    await editor.getByText("End must be after start.").waitFor();
    await editor.getByLabel("End date").fill("2026-12-22");
    await capture(page, width + "-editor");
    await editor.getByRole("button", { name: "Save event" }).tap();
    await page.getByRole("button", { name: "Edit QA overnight" }).waitFor();
    await page.getByRole("button", { name: "Next day" }).tap();
    await page.getByRole("button", { name: "Edit QA overnight" }).waitFor();
    await page.reload();
    await page.getByRole("button", { name: "Edit QA overnight" }).tap();
    const edit = page.getByRole("dialog", { name: "Edit event" });
    assert.equal(await edit.getByLabel("Start time").inputValue(), "23:45");
    assert.equal(await edit.getByLabel("Category (optional)").inputValue(), "Music lessons");
    assert.equal(await edit.getByLabel("End date").inputValue(), "2026-12-22");
    await edit.getByLabel("Event title").fill("QA birthday");
    await edit.getByLabel("All-day event").check();
    await edit.getByRole("button", { name: "Save event" }).tap();
    await page.getByRole("button", { name: "Edit QA birthday" }).waitFor();
    assert.match(page.url(), /date=2026-12-21/);
    assert.equal(await page.getByText("All day", { exact: true }).count(), 3);

    const itemId = await page.getByRole("button", { name: "Edit QA birthday" }).getAttribute("data-value");
    const second = await context.newPage();
    await second.clock.setFixedTime(new Date("2026-12-21T17:00:00Z"));
    await second.goto(base + "?event=" + itemId.split(":")[1]);
    await second.getByRole("dialog", { name: "Edit event" }).waitFor();
    const firstButton = page.getByRole("button", { name: "Edit QA birthday" });
    await firstButton.tap();
    await edit.getByLabel("Event title").fill("QA birthday updated");
    await edit.getByRole("button", { name: "Save event" }).tap();
    await page.getByRole("button", { name: "Edit QA birthday updated" }).waitFor();
    await second.getByLabel("Event title").fill("Stale event");
    await second.getByRole("button", { name: "Save event" }).tap();
    await second.getByText(/This event changed in another tab/).waitFor();
    await second.close();

    await page.getByRole("button", { name: "Edit QA birthday updated" }).tap();
    await edit.getByRole("button", { name: "Remove event" }).tap();
    let confirm = page.getByRole("dialog", { name: "Remove this event?" });
    await confirm.getByRole("button", { name: "Keep event" }).tap();
    await edit.getByRole("button", { name: "Remove event" }).tap();
    confirm = page.getByRole("dialog", { name: "Remove this event?" });
    await confirm.getByRole("button", { name: "Remove event" }).tap();
    await page.getByRole("status").getByText("Event removed.").waitFor();
    await page.reload();
    await page.getByRole("button", { name: "Edit School drop-off" }).waitFor();
    assert.equal(await page.getByRole("button", { name: /Edit QA/ }).count(), 0);

    await page.getByRole("button", { name: /Household time zone/ }).tap();
    const zone = page.getByRole("dialog", { name: "Household time zone" });
    const dropdown = zone.getByRole("combobox", { name: "Time zone", exact: true });
    await dropdown.selectOption("America/Los_Angeles");
    assert.match(await dropdown.locator("option:checked").textContent(), /Pacific Time · Oregon/);
    await dropdown.selectOption("America/Boise");
    assert.match(await dropdown.locator("option:checked").textContent(), /Ontario, Oregon/);
    await dropdown.selectOption("Pacific/Auckland");
    await zone.getByRole("button", { name: "Save time zone" }).tap();
    await page.getByText("Today · Tuesday, December 22").waitFor();
    await page.goto(base + "?date=2026-12-21&view=day");
    await page.getByRole("button", { name: "Edit Library books due" }).waitFor();
    assert.equal(await page.getByRole("button", { name: "Edit Swim practice" }).count(), 0);
    await page.getByRole("button", { name: "Next day" }).tap();
    await page.getByRole("button", { name: "Edit Swim practice" }).tap();
    assert.equal(await edit.getByLabel("Start time").inputValue(), "16:00");
    await edit.getByText("Times in UTC").waitFor();
    await page.keyboard.press("Escape");
    await edit.waitFor({ state: "hidden" });
    assert.deepEqual(errors, []);
    console.log("Passed browser flows at " + width + " × " + height);
    await context.close();
  }
  const feedPage = await browser.newPage({ timezoneId: "UTC" });
  await feedPage.clock.setFixedTime(new Date("2026-12-21T17:00:00Z"));
  await feedPage.route(base + "config.js", (route) => route.fulfill({
    contentType: "text/javascript",
    body: 'export const config = { projectionUrl: "./projection", householdTimeZone: "UTC" };',
  }));
  const item = {
    id: "chore-92", sourceApp: "my-lists", title: "Feed chore",
    kind: "all-day", date: "2026-12-21", sourceUrl: "https://lists.example.com/chores/92",
  };
  let version = 1;
  await feedPage.route(base + "projection", (route) => route.fulfill({ json: { version, items: [item] } }));
  await feedPage.goto(base);
  const feedItem = feedPage.getByRole("link", { name: "Open in My Lists: Feed chore" });
  await feedItem.waitFor();
  assert.equal(await feedItem.getAttribute("href"), item.sourceUrl);
  assert.equal(await feedPage.getByText("Water the plants").count(), 0);
  version = 2;
  await feedPage.reload();
  await feedPage.getByRole("alert").getByText(/Companion events could not be loaded/).waitFor();
  await feedPage.getByRole("button", { name: "Edit School drop-off" }).waitFor();
  assert.equal(await feedItem.count(), 0);
  console.log("Passed browser feed replacement and failure flows.");
} finally {
  await browser?.close();
  server.close();
}

async function assertNoHorizontalScroll(page) {
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
}
async function capture(page, name) {
  if (!process.env.CALENDAR_SCREENSHOTS) return;
  await mkdir(process.env.CALENDAR_SCREENSHOTS, { recursive: true });
  await page.screenshot({ path: process.env.CALENDAR_SCREENSHOTS + "/" + name + ".png", fullPage: true });
}
