"use strict";

let getCurrentAndUpcomingEvents = require("./events");

module.exports = { invokeFeatureExamples };

/**
 * Invocation helper for feature examples
 */
function invokeFeatureExamples(config, req) {
  let result = {
    data: {},
    error: {},
  };

  // if the user is not logged in, there's not a lot we can do
  if (!req.user) {
    return Promise.resolve(result);
  }

  return getCurrentAndUpcomingEvents(config, req.session.oauth_access_token)
    .then((data) => {
      result.data.events = data;
    })
    .catch((err) => {
      console.error("Error loading events", err);
      result.error.events = "unable to load events";
    })
    .then(() => {
      return result;
    });
}
