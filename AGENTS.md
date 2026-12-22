# AGENTS.md – DartSync

Clickable dartboard web app. Vue 3 + TypeScript + Vite, rendered with HTML canvas.

## Commands

- `npm install` – install dependencies (Node `^22.18.0 || >=24.12.0`)
- `npm run dev` – start Vite dev server
- `npm run type-check` – `vue-tsc --build`
- `npm run build` – type-check, then `vite build` (output in `dist/`)
- `npm run preview` – serve the built app
- `npm run relay` – start the remote-board relay server (`PORT`, `RELAY_ORIGINS`)
- `npm test` – run Vitest unit tests (`src/**/__tests__/`)
- `npm run coverage` – tests with v8 coverage; reports in `coverage/` (git-ignored), summary printed to the terminal. **Fails below 90%** statements/branches/functions/lines (`COVERAGE_MIN`, default 90, read by `vite.config.ts`; CI sets the same value in `.github/workflows/ci.yml`); CI runs it, so add tests with new code

## Structure

- `src/main.ts` – app entry
- `src/App.vue` – page: board, score list, total, reset
- `src/components/DartBoard.vue` – canvas component; converts mouse position to board mm, emits `hit` (`DartHit`)
- `src/darts/geometry.ts` – board dimensions (mm), sector order, pure `hitTest(x, y)` scoring
- `src/darts/games/common.ts` – behaviour shared by every game: `DARTS_PER_TURN`, the `GameBase` state fields, `newGameBase`, `passTurn`, `afterDart`, `declareWinner`, `isOver`, `currentPlayer`. New games must reuse these and keep only their own rules in their module
- `src/darts/games/` – pure game engines: `x01.ts` (501 double out, 1-2 players), `cricket.ts` (cut throat, 1-4 players), `index.ts` (`newGame`, `throwDart`, `GAMES` limits). States are immutable; every dart is `throwDart(state, hit) -> state`
- `src/components/GameSetup.vue`, `GameScoreboard.vue` – game selection and scoreboards
- `src/darts/sdb.ts` (pure frame decoder), `sdbConnection.ts` (Web Bluetooth client, takes the bluetooth object as a parameter so tests can fake it) – Canaveral ED 900 / SDBplay boards. Protocol is experimental (from the HomeDarts for Autodarts project), unverified on hardware. `boardConnection.ts` holds the status type and error helpers shared with `useBoard.ts`
- `src/darts/useBoard.ts` – the single "Connect board" flow: one Web Bluetooth picker (Granboard service or name prefix `SDB`), routes by device name to the Granboard or SDB driver; dependencies are injectable for tests
- Remote board: `src/darts/remote.ts` (pure: message type, validation of untrusted messages, room codes; also run by Node, so it must not have runtime imports), `remoteConnection.ts` (WebSocket client, socket factory injectable), `useRemote.ts` (host shares / guest plays), `components/RemoteConnection.vue`, and `server/relay.ts` (WebSocket relay using `ws`, started with `npm run relay` via `server/start.ts`; Node runs the `.ts` files directly, so relative imports there need the `.ts` extension). `darts/connectionMode.ts` picks the mode from `location.hostname` (localhost → local, any other host → remote; tests of remote mode stub `location`); a guest's game depends on the relay status, a host's on its local board
- `src/components/BoardConnection.vue` – the one connect/disconnect panel
- `skipTurn` in `src/darts/games` – gives the rest of a turn away; the ED 900 does not report misses
- `src/darts/boardRequirement.ts` – a game can only start with a connected board (`canStartGame`); `npm run dev` bypasses it (`import.meta.env.DEV` in App.vue): games start with or without a board there, production builds always require one. Vitest counts as dev, so App tests that check the requirement use `vi.stubEnv('DEV', false)`
- `src/darts/drawBoard.ts` – canvas drawing, origin at board center, units in mm
- `dist/` – build output, do not edit

## Conventions

- Keep scoring logic in `src/darts/geometry.ts` as pure functions, with no Vue or DOM dependencies, so it is easy to test.
- Coordinates: board center is (0,0), y grows downward, units are mm (standard 170 mm double outer radius, 225 mm including numbers).
- Sector order clockwise from top: 20,1,18,4,13,6,10,15,2,17,3,19,7,16,8,11,14,9,12,5. Sector 20 is centered on top.
- Use `<script setup lang="ts">` and typed `defineProps` / `defineEmits`.
- Keep functions small and reuse existing helpers before adding new ones.
- Run `npm run type-check` before finishing a change.
