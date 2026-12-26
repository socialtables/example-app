"use strict";

const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const getCurrentAndUpcomingEvents = require("../feature-examples/events");
const { startServer, sendJSON } = require("./helpers");

let server;
let events = [];

before(async () => {
  server = await startServer((req, res) => sendJSON(res, 200, events));
});

after(() => server.close());

const config = () => ({ socialtables_api_host: server.url });
const now = Date.UTC(2026, 11, 26);
const day = 24 * 60 * 60 * 1000;

/** Builds an item shaped like the /4.0/events response */
function item(name, start, end, extra = {}) {
  return {
    permissions: ["view_events"],
    data: { id: name, name, start_epoch: start, end_epoch: end, archived: 0, deleted: 0, ...extra },
  };
}

test("splits events into current and upcoming, sorted by start", async () => {
  events = [
    item("upcoming later", now + 10 * day, now + 11 * day),
    item("past", now - 10 * day, now - 9 * day),
    item("current long", now - 100 * day, now + 100 * day),
    item("upcoming soon", now + day, now + day),
    item("current recent", now - day, now + day),
  ];

  const result = await getCurrentAndUpcomingEvents(config(), "tok", now);

  assert.deepEqual(
    result.currentEvents.map((event) => event.name),
    ["current long", "current recent"],
  );
  assert.deepEqual(
    result.upcomingEvents.map((event) => event.name),
    ["upcoming soon", "upcoming later"],
  );
});

test("skips archived, deleted and undated events", async () => {
  events = [
    item("archived", now + day, now + day, { archived: 1 }),
    item("deleted", now + day, now + day, { deleted: 1 }),
    item("null date", null, null),
    item("zero date", 0, 0),
    item("kept", now + day, now + day),
  ];

  const result = await getCurrentAndUpcomingEvents(config(), "tok", now);

  assert.deepEqual(result.currentEvents, []);
  assert.deepEqual(
    result.upcomingEvents.map((event) => event.name),
    ["kept"],
  );
});

test("an event without an end date ends when it starts", async () => {
  events = [item("no end", now - 1, null)];

  const result = await getCurrentAndUpcomingEvents(config(), "tok", now);

  assert.deepEqual(result.currentEvents, []);
  assert.deepEqual(result.upcomingEvents, []);
});

test("formats start and end dates in UTC", async () => {
  events = [item("dated", Date.UTC(2027, 1, 3), Date.UTC(2027, 1, 5))];

  const [event] = (await getCurrentAndUpcomingEvents(config(), "tok", now)).upcomingEvents;

  assert.equal(event.startDate, "Feb 3, 2027");
  assert.equal(event.endDate, "Feb 5, 2027");
});

test("returns empty lists when the user has no events", async () => {
  events = [];
  const result = await getCurrentAndUpcomingEvents(config(), "tok", now);
  assert.deepEqual(result, { currentEvents: [], upcomingEvents: [] });
});
