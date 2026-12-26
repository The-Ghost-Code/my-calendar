import {
  calendarLink, eventLink, eventsForDate, FAMILY_SOURCE, itemKey, readProjection,
} from "./calendar-v1.js";
import { calendarChores, calendarLists, createState, familyStorageKey, migrateState, useFamily } from "./lists-model.js";
import { config } from "./config.js";
import {
  deviceZone, formatDate, formatTime, formatTimeRange, isDate, isZone, monthShift, shift, todayIn,
  wallFields, wallInstant, weekStart,
} from "./dates.js";
import { companionFixtures, familyFixtures } from "./fixtures.js";
import { icon } from "./icons.js";
import { FAMILY_STORAGE_KEY, readFamilyEvents, updateFamilyEvents } from "./storage.js";

const $ = (selector) => document.querySelector(selector);
const base = new URL("./", location.href);
const zoneKey = "my-calendar:household-zone:v1";
const listsKey = "my-lists.v1";
const listsUrl = new URL(base.pathname === "/calendar/" ? "../lists/" : "../my-lists/", base).href;
const fixtureKey = "my-calendar:fixture-anchor:v1";
const sources = new Map([
  [FAMILY_SOURCE, { label: "Family events", badge: "Family", color: "family", icon: "family" }],
  ["my-kitchen", { label: "My Kitchen", color: "kitchen", icon: "kitchen" }],
  ["my-lists", { label: "My Lists", color: "lists", icon: "lists" }],
  ["my-fitness", { label: "My Fitness", color: "fitness", icon: "fitness" }],
]);
const zoneLabels = new Map([
  ["America/Los_Angeles", "Pacific Time · Oregon, Los Angeles"],
  ["America/Boise", "Mountain Time · Ontario, Oregon and Boise"],
  ["America/Denver", "Mountain Time · Denver"],
  ["America/Phoenix", "Arizona · Phoenix"],
  ["America/Chicago", "Central Time · Chicago"],
  ["America/New_York", "Eastern Time · New York"],
  ["America/Anchorage", "Alaska · Anchorage"],
  ["Pacific/Honolulu", "Hawaii · Honolulu"],
  ["UTC", "UTC"],
]);
const defaultCategories = ["Appointment", "Birthday", "Family", "Health", "School", "Sports", "Travel", "Work"];
const sourceInfo = (id) => sources.get(id) ?? { label: id, color: "linked", icon: "calendar" };
const editor = $("#editor");
const form = $("#event-form");
const fields = form.elements;
const zoneForm = $("#zone-form");
const hiddenSources = new Set();
const html = (value) => String(value).replace(/[&<>"']/g, (char) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
})[char]);

let zone = isZone(config.householdTimeZone) ? config.householdTimeZone : deviceZone();
try {
  const saved = localStorage.getItem(zoneKey);
  if (isZone(saved)) zone = saved;
} catch {
  // The first read of the family store will report unavailable browser storage.
}
let today = todayIn(zone);
let selected = today;
let month = today.slice(0, 7);
let view = "day";
let family = [];
let companions = [];
let localLists;
let scheduledForDate = () => [];
let activeEvent;
let editorZone;
let opener = null;
let writing = false;
let familyProblem = "";
let companionProblem = "";
let noticeTimer;

const pretty = (date) => formatDate(date, { weekday: "long", month: "long", day: "numeric" });
const monthLabel = (value) => formatDate(value + "-01", { month: "long", year: "numeric" });
function monthDates() {
  const start = weekStart(month + "-01");
  return Array.from({ length: 42 }, (_, index) => shift(start, index));
}

function deriveItems() {
  const start = view === "week" ? weekStart(selected) : selected;
  const dates = view === "week" ? Array.from({ length: 7 }, (_, index) => shift(start, index)) : [start];
  const visibleDates = new Set([...monthDates(), ...dates]);
  const scheduled = hiddenSources.has("my-lists") ? [] : [...visibleDates].flatMap(scheduledForDate);
  return [...family, ...companions, ...scheduled].filter((item) => !hiddenSources.has(item.sourceApp));
}

function syncClock() {
  today = todayIn(zone);
  $("#today-label").textContent = "Today · " + pretty(today);
  const label = zoneLabels.get(zone)?.split(" · ")[0] ?? zone.replaceAll("_", " ");
  $("#zone").innerHTML = icon("clock") + "<span>" + html(label) + "</span>" + icon("down");
  $("#zone").setAttribute("aria-label", "Household time zone, " + zone);
}

function readRoute() {
  const params = new URLSearchParams(location.search);
  const date = params.get("date");
  const event = family.find((item) => item.id === params.get("event"));
  selected = isDate(date) ? date : today;
  if (event) selected = event.kind === "all-day" ? event.date : todayIn(zone, new Date(event.start));
  month = selected.slice(0, 7);
  view = ["week", "month"].includes(params.get("view")) ? params.get("view") : "day";
  return event;
}

function navigate(date, mode = view) {
  selected = date;
  month = date.slice(0, 7);
  view = mode;
  const url = calendarLink(location.href, selected, view);
  if (url !== location.href) history.pushState(null, "", url);
  render();
}

function button(label, options) {
  const { action, value = "", current = "", type = "", symbol, title } = options;
  return '<button type="button" class="' + type + '" data-action="' + action + '" data-value="' + html(value) +
    '" ' + current + (title ? ' aria-label="' + html(title) + '"' : "") + ">" +
    (symbol ? icon(symbol) : "") + label + "</button>";
}

function monthGrid(items, fullSize) {
  const weekdays = fullSize ? ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] : ["M", "T", "W", "T", "F", "S", "S"];
  const cells = monthDates().map((date) => {
    const day = eventsForDate(items, date, zone);
    const bySource = [...new Set(day.map((item) => item.sourceApp))];
    const markers = bySource.map((id) => '<span class="source-dot ' + sourceInfo(id).color + '"></span>').join("");
    const count = day.length + (day.length === 1 ? " event" : " events");
    const details = day.length ? count + ", " + bySource.map((id) => sourceInfo(id).label).join(", ") : "No events";
    const preview = fullSize ? day.slice(0, 2).map((item) =>
      '<span class="month-preview ' + sourceInfo(item.sourceApp).color + '">' + html(item.title) + "</span>").join("") : "";
    const more = fullSize && day.length > 2 ? '<span class="month-more">+' + (day.length - 2) + " more</span>" : "";
    return button('<span class="date-number">' + Number(date.slice(-2)) + '</span><span class="markers">' + markers + "</span>" + preview + more, {
      action: fullSize ? "open-day" : "pick", value: date, title: pretty(date) + ", " + details,
      current: 'aria-pressed="' + (date === selected) + '"' + (date === today ? ' aria-current="date"' : ""),
      type: (fullSize ? "month-day" : "mini-day") + (date.startsWith(month) ? "" : " extra") + (day.length ? " busy" : ""),
    });
  });
  return '<div class="' + (fullSize ? "month-grid" : "mini-grid") + '">' +
    weekdays.map((day) => '<span aria-hidden="true">' + day + "</span>").join("") + cells.join("") + "</div>";
}

function renderSidebar(items) {
  const sourceIds = [...new Set([...sources.keys(), ...companions.map((item) => item.sourceApp)])];
  $("#sidebar").innerHTML = `
    <section class="panel mini" aria-label="Month picker" ${view === "month" ? "hidden" : ""}>
      <div class="mini-heading">
        <h2>${html(monthLabel(month))}</h2>
        <div class="mini-arrows">
          ${button("", { action: "month-back", type: "icon-button", title: "Previous month", symbol: "left" })}
          ${button("", { action: "month-forward", type: "icon-button", title: "Next month", symbol: "right" })}
        </div>
      </div>
      ${view === "month" ? "" : monthGrid(items, false)}
    </section>
    <section class="panel sources" aria-labelledby="sources-heading">
      <h2 id="sources-heading">Calendars</h2>
      ${sourceIds.map((id) => {
        const source = sourceInfo(id);
        return button('<span class="source-dot ' + source.color + '"></span><span>' + html(source.label) + "</span>", {
          action: "source", value: id, type: "filter", current: 'aria-pressed="' + !hiddenSources.has(id) + '"',
        });
      }).join("")}
      ${!config.projectionUrl ? `<p class="fixture-note">${localLists ? "Meals and workouts are samples. My Lists uses this browser." : "Companion events are sample data."}</p>` : ""}
    </section>`;
}

function rangeLabel(start) {
  const end = shift(start, 6);
  const first = formatDate(start, { month: "short", day: "numeric", ...(start.slice(0, 4) !== end.slice(0, 4) ? { year: "numeric" } : {}) });
  const last = formatDate(end, { month: "short", day: "numeric", year: "numeric" });
  return first + " – " + last;
}

function renderNavigation() {
  const start = weekStart(selected);
  const dates = Array.from({ length: 7 }, (_, index) => shift(start, index));
  $("#navigation").innerHTML = `
    <div class="toolbar">
      <div class="period-control">
        <div class="direction">
          ${button("", { action: "prev", title: "Previous " + view, type: "icon-button", symbol: "left" })}
          ${button("", { action: "next", title: "Next " + view, type: "icon-button", symbol: "right" })}
        </div>
        ${button("Today", { action: "today", type: "secondary today-button" })}
      </div>
      <div class="view-switch" role="group" aria-label="Calendar view">
        ${["day", "week", "month"].map((mode) => button(mode[0].toUpperCase() + mode.slice(1), {
          action: "view", value: mode, symbol: mode === "month" ? "calendar" : mode, current: 'aria-pressed="' + (view === mode) + '"',
        })).join("")}
      </div>
    </div>
    <div class="week-strip" aria-label="Days of the selected week" ${view === "month" ? "hidden" : ""}>
      ${dates.map((date) => button(
        "<span>" + html(formatDate(date, { weekday: "short" })) + "</span><strong>" + Number(date.slice(-2)) + "</strong>",
        {
          action: "select-date", value: date, title: pretty(date),
          current: 'aria-pressed="' + (date === selected) + '"' + (date === today ? ' aria-current="date"' : ""),
        },
      )).join("")}
    </div>`;
}

function timeLabel(item, date, compact) {
  if (item.kind === "all-day") return "All day";
  const startHere = todayIn(zone, new Date(item.start)) === date;
  const endHere = todayIn(zone, new Date(item.end)) === date;
  const start = formatTime(item.start, zone);
  const end = formatTime(item.end, zone);
  if (!startHere && !endHere) return "Continues";
  if (!startHere) return "Until " + end;
  if (!endHere) return start + " onward";
  return compact ? formatTimeRange(item.start, item.end, zone) : start + "<small>to " + end + "</small>";
}

function eventRow(item, date, compact = false) {
  const external = item.sourceApp !== FAMILY_SOURCE;
  const source = sourceInfo(item.sourceApp);
  const label = html((external ? "Open in " + source.label + ": " : "Edit ") + item.title);
  const contents = `
    ${compact ? '<span class="compact-time">' + timeLabel(item, date, true) + "</span>" : '<span class="event-icon">' + icon(source.icon) + "</span>"}
    <strong>${html(item.title)}</strong>
    <span class="event-tags"><span class="badge">${html(source.badge ?? source.label)}</span>
      ${item.category ? '<span class="category">' + html(item.category) + "</span>" : ""}</span>
    <span class="event-action">${icon(external ? "external" : "edit")}</span>`;
  const className = "event-card " + source.color;
  const card = external
    ? '<a class="' + className + '" href="' + html(item.sourceUrl) + '" target="_blank" rel="noopener noreferrer" aria-label="' + label + '">' + contents + "</a>"
    : '<button class="' + className + '" data-action="edit" data-value="' + html(itemKey(item)) + '" type="button" aria-label="' + label + '">' + contents + "</button>";
  if (compact) return "<li>" + card + "</li>";
  return '<li class="event-row"><span class="time-label">' + timeLabel(item, date, false) + "</span>" + card + "</li>";
}

function renderSchedule(items) {
  if (view === "month") {
    $("#schedule").innerHTML = `
      <div class="schedule-heading"><h2>${html(monthLabel(month))}</h2></div>
      ${monthGrid(items, true)}`;
    return;
  }
  if (view === "week") {
    const start = weekStart(selected);
    const days = Array.from({ length: 7 }, (_, index) => shift(start, index));
    $("#schedule").innerHTML = `
      <div class="schedule-heading"><h2>${html(rangeLabel(start))}</h2></div>
      <div class="week-board">
        ${days.map((date) => {
          const day = eventsForDate(items, date, zone);
          return `<section class="week-column">
            <h3>${button(
              "<span>" + html(formatDate(date, { weekday: "short" })) + "</span><strong>" + Number(date.slice(-2)) + "</strong>",
              { action: "open-day", value: date, title: "Open " + pretty(date), current: date === today ? 'aria-current="date"' : "" },
            )}</h3>
            ${day.length ? '<ul class="compact-events">' + day.map((item) => eventRow(item, date, true)).join("") + "</ul>" : '<p class="week-empty">No events</p>'}
          </section>`;
        }).join("")}
      </div>`;
    return;
  }

  const day = eventsForDate(items, selected, zone);
  $("#schedule").innerHTML = `
    <div class="schedule-heading">
      <h2>${html(pretty(selected))}</h2>
      <span>${day.length} ${day.length === 1 ? "event" : "events"}</span>
    </div>
    ${day.length ? '<ul class="event-list">' + day.map((item) => eventRow(item, selected)).join("") + "</ul>" : `
      <div class="empty">
        <span>${icon("calendar")}</span>
        <h3>No events to show</h3>
        ${button("Add event", { action: "add", type: "secondary", symbol: "add" })}
      </div>`}
  `;
}

function render() {
  const focused = document.activeElement;
  const root = focused?.closest("#navigation, #sidebar, #schedule");
  syncClock();
  const problems = [familyProblem, companionProblem].filter(Boolean);
  $("#problem").hidden = !problems.length;
  $("#problem").textContent = problems.join(" ");
  $(".layout").classList.toggle("is-week", view === "week");
  $(".layout").classList.toggle("is-month", view === "month");
  const items = deriveItems();
  renderSidebar(items);
  renderNavigation();
  renderSchedule(items);
  if (root) {
    const replacement = [...root.querySelectorAll("[data-action]")].find((element) =>
      element.dataset.action === focused.dataset.action && element.dataset.value === focused.dataset.value);
    (replacement ?? (root.id === "schedule" ? $("#add-event") : null))?.focus({ preventScroll: true });
  }
}

function announce(message) {
  clearTimeout(noticeTimer);
  $("#notice").textContent = message;
  noticeTimer = setTimeout(() => { $("#notice").textContent = ""; }, 4000);
}

function errorFor(target, message) {
  const error = target.querySelector(".form-error");
  error.textContent = message;
  error.hidden = !message;
}

function syncFields() {
  for (const label of form.querySelectorAll(".timed")) {
    label.hidden = fields.allDay.checked;
    label.querySelector("input").disabled = fields.allDay.checked;
  }
  $("#date-label").textContent = fields.allDay.checked ? "Date" : "Start date";
  $("#editor-zone").hidden = fields.allDay.checked;
  $("#editor-zone").textContent = "Times in " + editorZone.replaceAll("_", " ");
}

function syncCategory() {
  const custom = fields.category.selectedIndex === fields.category.length - 1;
  $("#custom-category").hidden = !custom;
  fields.customCategory.disabled = !custom;
  fields.customCategory.required = custom;
}

function showEditor(event, trigger = document.activeElement) {
  activeEvent = event;
  opener = trigger;
  editorZone = event?.timeZone ?? zone;
  const timed = event?.kind === "timed";
  const start = timed ? wallFields(event.start, editorZone) : { date: event?.date ?? selected, time: "09:00" };
  const end = timed ? wallFields(event.end, editorZone) : { date: start.date, time: "10:00" };
  $("#editor-heading").textContent = event ? "Edit event" : "Add event";
  fields.title.value = event?.title ?? "";
  const categories = [...new Set([...defaultCategories, ...family.map((item) => item.category).filter(Boolean)])];
  fields.category.replaceChildren(
    new Option("No category", ""),
    ...categories.sort((a, b) => a.localeCompare(b)).map((name) => new Option(name, name)),
    new Option("Add a category…", ""),
  );
  fields.category.value = event?.category ?? "";
  fields.customCategory.value = "";
  syncCategory();
  fields.allDay.checked = event?.kind === "all-day";
  fields.date.value = start.date;
  fields.start.value = start.time;
  fields.endDate.value = end.date;
  fields.end.value = end.time;
  $("#remove-event").hidden = !event;
  errorFor(form, "");
  syncFields();
  editor.showModal();
}

function setWriting(value) {
  writing = value;
  form.querySelector('[type="submit"]').disabled = value;
  $("#remove-event").disabled = value;
}

function closeEditor() {
  if (editor.open) editor.close();
  (opener?.isConnected ? opener : $("#add-event")).focus({ preventScroll: true });
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (writing) return;
  const existing = activeEvent;
  try {
    errorFor(form, "");
    const id = existing?.id ?? crypto.randomUUID();
    const title = fields.title.value.trim();
    if (!title) throw new Error("Enter an event title.");
    const item = { id, title, sourceApp: FAMILY_SOURCE, sourceUrl: eventLink(base, id) };
    const category = fields.customCategory.disabled ? fields.category.value : fields.customCategory.value.trim();
    if (!fields.customCategory.disabled && !category) throw new Error("Enter a category name.");
    if (category) item.category = category;
    if (fields.allDay.checked) {
      Object.assign(item, { kind: "all-day", date: fields.date.value });
    } else {
      const start = wallInstant(fields.date.value, fields.start.value, editorZone, existing?.start);
      const end = wallInstant(fields.endDate.value, fields.end.value, editorZone, existing?.end);
      if (Date.parse(end) <= Date.parse(start)) throw new Error("End must be after start.");
      Object.assign(item, { kind: "timed", start, end, timeZone: editorZone });
    }
    setWriting(true);
    family = await updateFamilyEvents(localStorage, base, (current) => {
      const items = current ?? [];
      checkCurrent(items, existing);
      return [...items.filter((old) => old.id !== id), item];
    });
    familyProblem = "";
    hiddenSources.delete(FAMILY_SOURCE);
    const date = item.kind === "all-day" ? item.date : todayIn(zone, new Date(item.start));
    closeEditor();
    navigate(date);
    const updated = [...document.querySelectorAll('[data-action="edit"]')]
      .find((element) => element.dataset.value === itemKey(item));
    updated?.focus({ preventScroll: true });
    announce(existing ? "Event updated." : "Event added.");
  } catch (error) {
    errorFor(form, error.message || "The event could not be saved.");
  } finally {
    setWriting(false);
  }
});

function checkCurrent(items, existing) {
  if (!existing) return;
  const current = items.find((item) => item.id === existing.id);
  if (JSON.stringify(current) !== JSON.stringify(existing)) {
    throw new Error("This event changed in another tab. Close and reopen the editor to see the latest version.");
  }
}

fields.date.addEventListener("change", () => {
  if (!activeEvent || fields.endDate.value < fields.date.value) fields.endDate.value = fields.date.value;
});
fields.allDay.addEventListener("change", syncFields);
fields.category.addEventListener("change", () => {
  syncCategory();
  if (!fields.customCategory.disabled) fields.customCategory.focus();
});
form.addEventListener("input", () => errorFor(form, ""));
editor.addEventListener("cancel", (event) => {
  event.preventDefault();
  if (!writing) closeEditor();
});
$("#remove-event").addEventListener("click", () => {
  const confirmation = $("#remove-dialog");
  $("#remove-message").textContent = "“" + activeEvent.title + "” will be removed from the family calendar.";
  confirmation.returnValue = "";
  confirmation.showModal();
});
$("#remove-dialog").addEventListener("close", async (event) => {
  if (event.target.returnValue !== "remove") return;
  const existing = activeEvent;
  setWriting(true);
  try {
    family = await updateFamilyEvents(localStorage, base, (current) => {
      checkCurrent(current ?? [], existing);
      return current.filter((item) => item.id !== existing.id);
    });
    familyProblem = "";
    closeEditor();
    if (new URLSearchParams(location.search).has("event")) {
      history.replaceState(null, "", calendarLink(location.href, selected, view));
    }
    render();
    announce("Event removed.");
  } catch (error) {
    errorFor(form, error.message || "The event could not be removed.");
  } finally {
    setWriting(false);
  }
});

function populateZones() {
  const select = zoneForm.elements.timeZone;
  const common = document.createElement("optgroup");
  common.label = "United States and UTC";
  for (const [value, label] of zoneLabels) common.append(new Option(label, value));
  const other = document.createElement("optgroup");
  other.label = "Other time zones";
  const zones = new Set([zone, ...Intl.supportedValuesOf("timeZone")]);
  for (const value of [...zones].sort()) {
    if (!zoneLabels.has(value)) other.append(new Option(value.replaceAll("_", " "), value));
  }
  select.replaceChildren(common, other);
}
$("#zone").addEventListener("click", () => {
  populateZones();
  zoneForm.elements.timeZone.value = zone;
  errorFor(zoneForm, "");
  $("#zone-dialog").showModal();
});
zoneForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const next = zoneForm.elements.timeZone.value.trim();
  if (!isZone(next)) {
    errorFor(zoneForm, "Choose an IANA time zone, such as America/Chicago or UTC.");
    return;
  }
  try {
    localStorage.setItem(zoneKey, next);
  } catch {
    errorFor(zoneForm, "Browser storage is unavailable. The time zone could not be saved.");
    return;
  }
  const followsToday = selected === today;
  zone = next;
  $("#zone-dialog").close();
  today = todayIn(zone);
  navigate(followsToday ? today : selected);
  announce("Household time zone saved.");
});

$("#add-event").innerHTML = icon("add") + "Add event";
$("#add-event").addEventListener("click", () => showEditor());
for (const control of document.querySelectorAll("[data-close]")) {
  if (control.classList.contains("icon-button")) control.innerHTML = icon("close");
  control.addEventListener("click", () => {
    if (control.closest("dialog") === editor) {
      if (!writing) closeEditor();
    } else {
      control.closest("dialog").close();
    }
  });
}

$("#main").addEventListener("click", (event) => {
  const control = event.target.closest("[data-action]");
  if (!control) return;
  const { action, value } = control.dataset;
  switch (action) {
    case "prev":
    case "next": {
      const step = action === "prev" ? -1 : 1;
      if (view === "month") {
        const target = monthShift(month, step);
        const lastDay = shift(monthShift(target, 1) + "-01", -1).slice(-2);
        navigate(target + "-" + (selected.slice(-2) > lastDay ? lastDay : selected.slice(-2)));
      } else navigate(shift(selected, step * (view === "week" ? 7 : 1)));
      break;
    }
    case "today": navigate(todayIn(zone)); break;
    case "view": navigate(selected, value); break;
    case "pick": navigate(value, "day"); break;
    case "select-date": navigate(value); break;
    case "open-day":
      navigate(value, "day");
      $("#schedule h2").setAttribute("tabindex", "-1");
      $("#schedule h2").focus();
      break;
    case "month-back":
    case "month-forward":
      month = monthShift(month, action === "month-back" ? -1 : 1);
      render();
      break;
    case "source":
      if (hiddenSources.has(value)) hiddenSources.delete(value);
      else hiddenSources.add(value);
      render();
      break;
    case "add": showEditor(undefined, control); break;
    case "edit": {
      const record = family.find((item) => itemKey(item) === value);
      if (record) showEditor(record, control);
      break;
    }
  }
});

function loadFamily() {
  try {
    family = readFamilyEvents(localStorage, base) ?? [];
    familyProblem = "";
  } catch {
    familyProblem = "Saved family events could not be read. Other calendars are still available.";
  }
}

function fixtureAnchor() {
  try {
    const saved = JSON.parse(localStorage.getItem(fixtureKey));
    if (isDate(saved?.date) && isZone(saved?.zone)) return saved;
  } catch {
    // Use a fresh fictional schedule if its anchor is unavailable.
  }
  const anchor = { date: today, zone };
  try {
    localStorage.setItem(fixtureKey, JSON.stringify(anchor));
  } catch {
    // Fictional companion events remain available without browser storage.
  }
  return anchor;
}

async function loadCompanions(anchor) {
  try {
    let projection = companionFixtures(anchor.date, anchor.zone);
    if (config.projectionUrl) {
      const response = await fetch(config.projectionUrl, { cache: "no-store" });
      if (!response.ok) throw new Error("Feed request failed.");
      projection = await response.json();
    }
    const { items } = readProjection(projection);
    if (items.some((item) => item.sourceApp === FAMILY_SOURCE)) throw new Error("Unexpected source.");
    companions = items;
    if (!config.projectionUrl) {
      scheduledForDate = () => [];
      localLists = null;
      const raw = localStorage.getItem(listsKey);
      const roster = localStorage.getItem(familyStorageKey);
      if (raw || roster) {
        companions = items.filter(item => item.sourceApp !== "my-lists");
        localLists = useFamily(raw ? migrateState(JSON.parse(raw)) : createState(), JSON.parse(roster));
        const chores = calendarChores(localLists).map(({ id, title, date }) => ({
          id: id.slice("my-lists:".length), sourceApp: "my-lists", title, date, kind: "all-day", sourceUrl: listsUrl,
        }));
        companions.push(...readProjection({ version: 1, items: chores }).items);
        scheduledForDate = date => calendarLists(localLists, date, listsUrl);
      }
    }
    companionProblem = "";
  } catch {
    companionProblem = "Companion events could not be loaded. Family events are still available.";
  }
  render();
}

window.addEventListener("storage", (event) => {
  if (!config.projectionUrl && [listsKey, familyStorageKey, null].includes(event.key)) {
    void loadCompanions(anchor);
  }
  if (event.key === zoneKey) {
    zone = isZone(event.newValue) ? event.newValue : deviceZone();
    render();
  }
  if (event.key === FAMILY_STORAGE_KEY || event.key === null) {
    loadFamily();
    render();
  }
});
window.addEventListener("popstate", () => {
  const event = readRoute();
  if (editor.open) closeEditor();
  render();
  if (event) showEditor(event);
});
setInterval(() => {
  if (today !== todayIn(zone)) {
    if (selected === today && !new URLSearchParams(location.search).has("date")) {
      selected = todayIn(zone);
      month = selected.slice(0, 7);
    }
    render();
  }
}, 15_000);

const anchor = fixtureAnchor();
try {
  family = await updateFamilyEvents(localStorage, base,
    (current) => current ?? familyFixtures(anchor.date, anchor.zone, base));
} catch {
  loadFamily();
}
const linkedEvent = readRoute();
render();
if (linkedEvent) showEditor(linkedEvent);
void loadCompanions(anchor);
