"use strict";

const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { getJSON, postForm, USER_AGENT } = require("../api-client");
const { version } = require("../package.json");
const { startServer, sendJSON } = require("./helpers");

let server;

before(async () => {
  server = await startServer((req, res) => {
    if (req.url === "/ok") return sendJSON(res, 200, { hello: "world" });
    if (req.url === "/empty") return res.end();
    sendJSON(res, 404, { error: "not found" });
  });
});

after(() => server.close());

test("USER_AGENT includes the package version", () => {
  assert.equal(USER_AGENT, `SocialTablesExampleApp/${version}`);
});

test("getJSON sends bearer token and user agent, and parses JSON", async () => {
  const body = await getJSON(`${server.url}/ok`, "tok123");
  assert.deepEqual(body, { hello: "world" });

  const { headers } = server.requests.at(-1);
  assert.equal(headers.authorization, "Bearer tok123");
  assert.equal(headers["user-agent"], USER_AGENT);
  assert.equal(headers.accept, "application/json");
});

test("getJSON returns null for an empty body", async () => {
  assert.equal(await getJSON(`${server.url}/empty`, "tok"), null);
});

test("getJSON rejects on non-2xx responses", async () => {
  await assert.rejects(getJSON(`${server.url}/missing`, "tok"), { statusCode: 404 });
});

test("postForm sends a url-encoded form with the user agent", async () => {
  await postForm(`${server.url}/ok`, { code: "a b", grant_type: "authorization_code" });

  const { method, headers, body } = server.requests.at(-1);
  assert.equal(method, "POST");
  assert.match(headers["content-type"], /^application\/x-www-form-urlencoded/);
  assert.equal(headers["user-agent"], USER_AGENT);
  assert.equal(body, "code=a+b&grant_type=authorization_code");
});

test("postForm rejects on non-2xx responses", async () => {
  await assert.rejects(postForm(`${server.url}/missing`, {}), { statusCode: 404 });
});
