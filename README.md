# Social Tables Example App

A small Express app that shows how to integrate with Social Tables:

- Log users in with the OAuth 2.0 authorization code flow
- Call the Social Tables API with the user's access token
- List the user's current and upcoming events (`/4.0/events`)

## Requirements

- Node.js 22 or later (see `.nvmrc`)
- A Social Tables app ID and secret, with `http://localhost:3000/oauth/redirect`
  (or your `APP_HOST` + `/oauth/redirect`) registered as a redirect URL

## Setup

```sh
npm install
```

Create a `.env` file in the project root. Values in `.env` override the defaults
in `.env-defaults`. `.env` is git-ignored, so keep your secrets there.

```sh
SOCIALTABLES_APP_ID=your-app-id
SOCIALTABLES_APP_SECRET=your-app-secret
SESSION_SECRET=a-long-random-string
```

Generate a session secret with:

```sh
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

### Environment variables

| Variable                  | Required | Default                         | Description                                            |
| ------------------------- | -------- | ------------------------------- | ------------------------------------------------------ |
| `SOCIALTABLES_APP_ID`     | yes      |                                 | OAuth client ID for your app                           |
| `SOCIALTABLES_APP_SECRET` | yes      |                                 | OAuth client secret for your app                       |
| `SESSION_SECRET`          | yes      |                                 | Key used to sign the session cookie                    |
| `SOCIALTABLES_API_HOST`   | no       | `https://api.socialtables.com`  | API base URL                                           |
| `SOCIALTABLES_AUTH_HOST`  | no       | `https://auth.socialtables.com` | OAuth base URL                                         |
| `PORT`                    | no       | `3000`                          | Port the app listens on                                |
| `APP_HOST`                | no       | `http://localhost:$PORT`        | Public URL of this app, used to build the redirect URL |

## Running

```sh
npm start
```

Then open <http://localhost:3000>.

## Development

```sh
npm test              # run tests (node:test)
npm run lint          # ESLint
npm run format        # format with Prettier
npm run format:check  # check formatting without writing
```

## How it works

- `index.js` sets up Express, the cookie session and the OAuth routes.
  `/oauth/login-with-socialtables` stores a random `state` in the session and
  redirects to Social Tables. `/oauth/redirect` checks that `state`, exchanges
  the code for an access token and stores the token in the session.
- `api-client.js` wraps `fetch` for API calls. It sends the bearer token and a
  `SocialTablesExampleApp/<version>` user agent, and rejects on non-2xx responses.
- `feature-examples/` holds the API usage examples shown after login.

The session cookie is signed but **not encrypted**, so the access token in it can
be read by the user's browser. That is fine for this example; a production app
should keep tokens server-side.

## License

Apache-2.0
