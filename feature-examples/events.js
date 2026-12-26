"use strict";
const { getJSON } = require("../api-client");

module.exports = getCurrentAndUpcomingEvents;

const dateFormat = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeZone: "UTC" });

/**
 * Example of Events API usage; lists the user's current and upcoming events.
 *
 * - current: started on or before now, and ends after now
 * - upcoming: starts after now
 *
 * Archived, deleted and undated events are skipped. Each list is sorted
 * by start date, soonest first.
 *
 * @param config: a configuration object containing API host URLs
 * @param oauthToken: the OAuth bearer token for the user
 * @param now: the current time in epoch milliseconds (for tests)
 * @return a promise resolving { currentEvents, upcomingEvents }; each event has
 *         id, name, start and end (epoch ms), and startDate and endDate (display strings)
 */
async function getCurrentAndUpcomingEvents(config, oauthToken, now = Date.now()) {
  // GET /4.0/events returns every event the user can access, as
  // [{ permissions: [...], data: { id, name, start_epoch, end_epoch, ... } }]
  const body = await getJSON(`${config.socialtables_api_host}/4.0/events`, oauthToken);

  const events = (Array.isArray(body) ? body : [])
    .map((item) => item && item.data)
    .filter((event) => event && !event.archived && !event.deleted && event.start_epoch > 0)
    .map((event) => {
      const start = event.start_epoch;
      const end = Math.max(event.end_epoch || start, start);
      return {
        id: event.id,
        name: event.name,
        start,
        end,
        startDate: dateFormat.format(start),
        endDate: dateFormat.format(end),
      };
    })
    .sort((a, b) => a.start - b.start);

  return {
    currentEvents: events.filter((event) => event.start <= now && event.end > now),
    upcomingEvents: events.filter((event) => event.start > now),
  };
}
