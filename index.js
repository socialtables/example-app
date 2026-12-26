"use strict";
const crypto = require("node:crypto");
const { join } = require("node:path");

const express = require("express");
const cookieSession = require("cookie-session");
const { getJSON, postForm } = require("./api-client");
const featureExamples = require("./feature-examples");

module.exports = { createApp, loadConfig };

const REQUIRED_ENV = ["SOCIALTABLES_APP_ID", "SOCIALTABLES_APP_SECRET", "SESSION_SECRET"];

/**
 * Builds the app configuration from environment variables
 */
function loadConfig(env = process.env) {
  const port = Number(env.PORT) || 3000;
  return {
    port,
    socialtables_oauth_authorize_url: `${env.SOCIALTABLES_AUTH_HOST}/oauth/authorize`,
    socialtables_oauth_token_url: `${env.SOCIALTABLES_AUTH_HOST}/oauth/token`,
    socialtables_api_host: env.SOCIALTABLES_API_HOST,
    socialtables_app_id: env.SOCIALTABLES_APP_ID,
    socialtables_app_secret: env.SOCIALTABLES_APP_SECRET,
    oauth_redirect_url: `${env.APP_HOST || `http://localhost:${port}`}/oauth/redirect`,
    session_secret: env.SESSION_SECRET,
  };
}

/**
 * Compares two strings without leaking timing information
 */
function safeEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string") {
    return false;
  }
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  return bufA.length === bufB.length && crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Builds the express app for the given configuration
 */
function createApp(config) {
  const app = express();
  app.use(express.static(join(__dirname, "public")));

  // configure sessions in which we will store our OAuth bearer token;
  // this serves to eliminate the need for a datastore in this example.
  // the cookie is signed (not encrypted), so the key must stay secret.
  app.set("trust proxy", 1);
  app.use(
    cookieSession({
      name: "session",
      keys: [config.session_secret],
      httpOnly: true,
      sameSite: "lax",
      maxAge: 24 * 60 * 60 * 1000,
    }),
  );

  // configure templating engine
  app.set("views", join(__dirname, "views"));
  app.set("view engine", "ejs");

  // apply middleware to set the current user based on their OAuth bearer token
  app.use(function (req, res, next) {
    req.user = null;

    // no token, no problem
    const oauthToken = req.session.oauth_access_token;
    if (!oauthToken) {
      return next();
    }

    // make a request for user details corresponding to the token
    getJSON(`${config.socialtables_api_host}/4.0/oauth/token`, oauthToken)
      .then(function (tokenDetails) {
        // look up the user object based on the ID we received
        req.userID = tokenDetails.v4_id;
        return getJSON(
          `${config.socialtables_api_host}/4.0/users/${encodeURIComponent(tokenDetails.id)}`,
          oauthToken,
        );
      })
      .then(function (userDetails) {
        // apply the user object to the request
        req.user = userDetails;
        next();
      })
      .catch(function (err) {
        console.error("Error getting user details", err);
        next();
      });
  });

  /**
   * Initiates an OAuth authorization_code grant handshake with Social Tables.
   * A random `state` value is stored in the session and checked on the
   * redirect, which protects against login CSRF.
   */
  app.get("/oauth/login-with-socialtables", function (req, res) {
    const state = crypto.randomBytes(32).toString("hex");
    req.session.oauth_state = state;

    const params = new URLSearchParams({
      client_id: config.socialtables_app_id,
      redirect_uri: config.oauth_redirect_url,
      grant_type: "authorization_code",
      response_type: "code",
      state,
    });
    res.redirect(`${config.socialtables_oauth_authorize_url}?${params}`);
  });

  /**
   * Handles authorization code redirect from social tables
   */
  app.get("/oauth/redirect", function (req, res) {
    // the state is single-use
    const expectedState = req.session.oauth_state;
    delete req.session.oauth_state;

    // if the response indicated rejection, report the issue to the user
    if (req.query.error || !req.query.code) {
      return res.render("error", {
        error: req.query.error_description || "authorization failed",
      });
    }

    // reject redirects that did not start from our login link
    if (!safeEqual(req.query.state, expectedState)) {
      return res.status(400).render("error", {
        error: "invalid OAuth state; please try logging in again",
      });
    }

    // if we have an authorization_code, request an access_token from the API
    postForm(config.socialtables_oauth_token_url, {
      code: req.query.code,
      client_id: config.socialtables_app_id,
      client_secret: config.socialtables_app_secret,
      grant_type: "authorization_code",
      response_type: "token",
    })
      .then(function (tokenBody) {
        // if we got a token back, add it to the active session
        // and redirect to the root url; the user is now authenticated
        // (postForm rejects on non-2xx responses)
        if (tokenBody && tokenBody.access_token) {
          req.session.oauth_access_token = tokenBody.access_token;
          return res.redirect("/");
        }
        return res.render("error", { error: "failed to get an access token" });
      })
      .catch(function (err) {
        console.error("Error exchanging authorization code", err);
        res.render("error", { error: "failed to get an access token" });
      });
  });

  /**
   * Logout simply clears the session. The sameSite=lax cookie stops other
   * sites logging users out with images or forms, though a link that someone
   * clicks still can.
   */
  app.get("/logout", function (req, res) {
    req.session = null;
    res.redirect("/");
  });

  /**
   * Landing page - displays user details if they are present
   */
  app.get("/", function (req, res) {
    // if the user is not logged in, simply render
    if (!req.user) {
      return res.render("index", { user: null, features: null });
    }

    // otherwise, invoke feature examples and render
    return featureExamples
      .invokeFeatureExamples(config, req)
      .catch(function (err) {
        console.error("Error running feature examples", err);
        return { data: {}, error: { events: "unable to load examples" } };
      })
      .then(function (features) {
        res.render("index", { user: req.user, features });
      });
  });

  return app;
}

// start server when run directly (not when required by tests)
if (require.main === module) {
  require("dotenv").config({
    path: [join(__dirname, ".env"), join(__dirname, ".env-defaults")],
    quiet: true,
  });

  const missing = REQUIRED_ENV.filter((name) => !process.env[name]);
  if (missing.length > 0) {
    console.error(`Please set these environment variables (see README.md): ${missing.join(", ")}`);
    process.exitCode = 1;
  } else {
    const config = loadConfig();
    createApp(config).listen(config.port, function () {
      console.log(`Social Tables example app listening on port ${config.port}.`);
    });
  }
}
