"use strict";

const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { createApp, loadConfig } = require("..");
const { startServer, sendJSON } = require("./helpers");

let api;
let app;
let appServer;
let appURL;

before(async () => {
  // fake Social Tables auth + API server
  api = await startServer((req, res, body) => {
    if (req.method === "POST" && req.url === "/oauth/token") {
      const code = new URLSearchParams(body).get("code");
      return code === "good"
        ? sendJSON(res, 200, { access_token: "tok123" })
        : sendJSON(res, 400, { error: "invalid_grant" });
    }
    if (req.url === "/4.0/oauth/token") return sendJSON(res, 200, { id: "u1", v4_id: "v4u1" });
    if (req.url === "/4.0/users/u1") return sendJSON(res, 200, { id: "u1", name: "Test User" });
    if (req.url === "/4.0/events") return sendJSON(res, 200, []);
    sendJSON(res, 404, {});
  });

  const config = loadConfig({
    SOCIALTABLES_API_HOST: api.url,
    SOCIALTABLES_AUTH_HOST: api.url,
    SOCIALTABLES_APP_ID: "app-id",
    SOCIALTABLES_APP_SECRET: "app-secret",
    SESSION_SECRET: "test-session-secret",
  });
  app = createApp(config);
  await new Promise((resolve) => {
    appServer = app.listen(0, "127.0.0.1", resolve);
  });
  appURL = `http://127.0.0.1:${appServer.address().port}`;
});

after(async () => {
  await new Promise((resolve) => appServer.close(resolve));
  await api.close();
});

/** Merges Set-Cookie headers from a response into a cookie jar object */
function saveCookies(jar, response) {
  for (const cookie of response.headers.getSetCookie()) {
    const [pair] = cookie.split(";");
    const separator = pair.indexOf("=");
    jar[pair.slice(0, separator)] = pair.slice(separator + 1);
  }
  return jar;
}

function cookieHeader(jar) {
  return Object.entries(jar)
    .map(([name, value]) => `${name}=${value}`)
    .join("; ");
}

function get(path, jar = {}) {
  return fetch(`${appURL}${path}`, {
    redirect: "manual",
    headers: { cookie: cookieHeader(jar) },
  });
}

/** Starts a login and returns { jar, state } */
async function startLogin() {
  const response = await get("/oauth/login-with-socialtables");
  assert.equal(response.status, 302);
  const location = new URL(response.headers.get("location"));
  return { jar: saveCookies({}, response), state: location.searchParams.get("state") };
}

test("anonymous landing page shows the login link", async () => {
  const response = await get("/");
  assert.equal(response.status, 200);
  assert.match(await response.text(), /Log in with Socialtables/);
});

test("login redirects to the authorize URL with a random state", async () => {
  const response = await get("/oauth/login-with-socialtables");
  const location = new URL(response.headers.get("location"));

  assert.equal(location.origin + location.pathname, `${api.url}/oauth/authorize`);
  assert.equal(location.searchParams.get("client_id"), "app-id");
  assert.equal(location.searchParams.get("response_type"), "code");
  assert.match(location.searchParams.get("state"), /^[0-9a-f]{64}$/);

  const cookies = response.headers.getSetCookie().join("\n");
  assert.match(cookies, /samesite=lax/i);
  assert.match(cookies, /httponly/i);
});

test("full login flow signs the user in, and logout signs them out", async () => {
  const { jar, state } = await startLogin();

  const redirect = await get(`/oauth/redirect?code=good&state=${state}`, jar);
  assert.equal(redirect.status, 302);
  assert.equal(redirect.headers.get("location"), "/");
  saveCookies(jar, redirect);

  const home = await get("/", jar);
  const html = await home.text();
  assert.match(html, /Test User/);
  assert.match(html, /\(no current events\)/);
  assert.match(html, /\(no upcoming events\)/);
  assert.match(html, /<form method="post" action="\/logout">/);

  const logout = await fetch(`${appURL}/logout`, {
    method: "POST",
    redirect: "manual",
    headers: { cookie: cookieHeader(jar) },
  });
  assert.equal(logout.status, 302);
  saveCookies(jar, logout);

  const afterLogout = await get("/", jar);
  assert.match(await afterLogout.text(), /Log in with Socialtables/);
});

test("redirect with a wrong state is rejected", async () => {
  const { jar } = await startLogin();
  const response = await get("/oauth/redirect?code=good&state=forged", jar);
  assert.equal(response.status, 400);
  assert.match(await response.text(), /invalid OAuth state/);
});

test("redirect without a login session is rejected", async () => {
  const response = await get("/oauth/redirect?code=good&state=anything");
  assert.equal(response.status, 400);
});

test("state cannot be reused", async () => {
  const { jar, state } = await startLogin();
  const first = await get(`/oauth/redirect?code=bad&state=${state}`, jar);
  saveCookies(jar, first);
  const second = await get(`/oauth/redirect?code=good&state=${state}`, jar);
  assert.equal(second.status, 400);
});

test("failed token exchange shows an error", async () => {
  const { jar, state } = await startLogin();
  const response = await get(`/oauth/redirect?code=bad&state=${state}`, jar);
  assert.match(await response.text(), /failed to get an access token/);
});

test("logout is not available as GET", async () => {
  const response = await get("/logout");
  assert.equal(response.status, 404);
});
