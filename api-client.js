"use strict";

let { version } = require("./package.json");

const USER_AGENT = `SocialTablesExampleApp/${version}`;

module.exports = { getJSON, postForm, USER_AGENT };

/**
 * Parses a fetch response as JSON, rejecting on non-2xx statuses
 * (matching the old request-promise behaviour).
 */
async function parseJSON(response) {
  if (!response.ok) {
    let error = new Error(`${response.status} ${response.statusText} from ${response.url}`);
    error.statusCode = response.status;
    throw error;
  }
  let text = await response.text();
  return text ? JSON.parse(text) : null;
}

/**
 * GET a JSON resource with an OAuth bearer token
 */
async function getJSON(url, oauthToken) {
  let response = await fetch(url, {
    headers: {
      Accept: "application/json",
      "User-Agent": USER_AGENT,
      Authorization: `Bearer ${oauthToken}`,
    },
  });
  return parseJSON(response);
}

/**
 * POST a url-encoded form and parse the JSON response
 */
async function postForm(url, form) {
  let response = await fetch(url, {
    method: "POST",
    headers: {
      Accept: "application/json",
      "User-Agent": USER_AGENT,
    },
    body: new URLSearchParams(form),
  });
  return parseJSON(response);
}
