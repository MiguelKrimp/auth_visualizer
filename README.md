# auth_visualizer

auth_visualizer is a learning-focused tool for visualizing authentication flows in a realistic system setup. It uses an actual client/server/database architecture and models secured endpoints as they would exist in production in principle.

What makes this project special is flow introspection: every authentication flow can be intercepted, paused, and resumed step by step, while exposing internal state and intermediate data. This makes it possible to study how each flow works without reducing it to a toy example.

## Explore the diagrams

Run `npm ci`, then `npm run dev:client` to explore the five interactive previews without a backend. Select a message or expand a step to see its explanation. Turn off **Step mode** to play a preview automatically.

With the server connected, **Start flow** runs Basic Auth, JWT, WebAuthn, TOTP and OpenID Connect against real endpoints when configured. Use demo credentials only. **Inspect data** may reveal credentials and tokens. **Reset** clears the current trace. The gear icon opens user and picture administration. See the [setup guide (German)](docs/setup.md) for PostgreSQL, migrations, TOTP, Keycloak and tests.

For live development, configure PostgreSQL and the server variables in `.env.development` (see `packages/server/src/Environment.ts`). Set `CLIENT_API_BASE_URL` to the server origin for Vite. Run `npm run build -w @auth-visualizer/common` first, then start `npm run dev:server` and `npm run dev:client` in separate terminals. The protected resource needs a picture in the database.

## Project Structure

- `packages/common` - Shared auth flow contracts and spy session types.
- `packages/server` - Express server, middleware, resources, and database code.
- `packages/client` - React client to select and inspect auth flows.
- `tsconfig.base.json` - Shared TypeScript compiler options.
- `tsconfig.json` - Workspace TypeScript project references.

## Scripts

- `npm run dev:client`, `npm run dev:server`, `npm run dev:common` - Start the corresponding workspace in development mode.
- `npm run build` - Build common, server, and client packages, copy build client to server.
- `npm run artifact:build` - Build the app and stage a runnable runtime artifact in `artifacts/runtime`.
- `npm start` - Run the built server package.
- `npm test` - Run tests after building. Set `TEST_ORIGIN` to an isolated server to enable integration tests.
- `npm run lint` - Run linting across all workspaces.

## Run On Another Machine

1. Download and extract the release from the Releases page.
2. In the extracted folder, create a `.env.production` file in the root.
3. Start the server from the artifact root:
   - `node --env-file=.env.production packages/server/dist/index.js`

## Issue plan

[Implementation plan for open issues (German)](docs/issue-plan.md)
