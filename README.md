# DartSync

[![CI](https://github.com/drautureau/DartSync/actions/workflows/ci.yml/badge.svg)](https://github.com/drautureau/DartSync/actions/workflows/ci.yml)

A clickable dartboard web app built with Vue 3, TypeScript and Vite. Click the board to throw a dart and see the score, or connect a Granboard 3s and have your real throws appear on screen.

## Features

- Canvas-drawn dartboard with standard dimensions and sector order
- Click to throw: scores singles, doubles, trebles, outer bull (25) and bullseye (50)
- Hover highlights the segment under the cursor
- Two games, playable by clicking the board or with a Granboard:
  - **501 double out**, 1 or 2 players. Finish exactly on a double (the bullseye counts). Going below zero, leaving 1, or finishing on a non-double is a bust and restores your score from the start of the turn
  - **Cricket cut throat**, 1 to 4 players. Close 20, 19, 18, 17, 16, 15 and the bull with 3 marks each. Extra marks on a number you have closed give points to opponents who have not closed it. Lowest score wins once you have closed everything. Alone, you win by closing everything
- Free play mode with a running score total and throw history
- **Next player** button (also on the Canaveral board) to give away the rest of a turn after darts that missed
- Canaveral ED 900 connection over Web Bluetooth *(experimental, see below)*
- Granboard 3s connection over Web Bluetooth. Real hits are shown in the list and highlighted on the board, and the board's LEDs light the segment you hit

## Getting started

Requires Node `^22.18.0 || >=24.12.0`.

```sh
npm install
npm run dev
```

| Command | What it does |
|---|---|
| `npm run dev` | Start the Vite dev server |
| `npm test` | Run the Vitest unit tests |
| `npm run coverage` | Run the tests with code coverage (HTML report in `coverage/`). Fails if any metric is below 90% |
| `npm run type-check` | Type-check with `vue-tsc` |
| `npm run build` | Type-check, then build for production into `dist/` |

## Remote board (play a board that is somewhere else)

The mode follows the address the page is opened from. Served from **localhost** (`npm run dev`, `npm run preview`) the app is in **local** mode: the board is next to this device, as above. Served from **any other host** (for example the deployed site) it is in **remote** mode. Remote needs a small relay server that passes messages between devices:

```
board --Bluetooth--> host page --WebSocket--> relay server --WebSocket--> guest page (the game)
```

1. Start the relay: `npm run relay` (port `8787`; set `PORT` to change it, and `RELAY_ORIGINS=https://your.site` to accept only your site's pages). For use outside your own network put it behind TLS (`wss://`), because browsers refuse `ws://` from an `https://` page.
2. Point the app at it: type the address in **Relay server**, or set `VITE_RELAY_URL` when building (default `ws://localhost:8787`, which only suits testing on one machine).
3. On the device next to the board (Chrome/Edge/Android): choose **Share the board next to me**, click **Connect board**, then **Start sharing**. It shows an 8-character room code.
4. On the playing device (any browser, no Bluetooth needed): choose **Play a board shared by someone else**, type the code and click **Join**.

Each dart and each press of the board's *next player* button is forwarded to every guest in the room (up to 8). Guests cannot send anything. The relay keeps nothing and only forwards well-formed board messages. The host also plays what its own board reports; start the game on the device you play on.

The room code is the only secret: anyone who has it can watch that board's throws (not control anything). It is random (about 40 bits) and rooms disappear when empty, but there is no login. The relay is not a hosted service: you run it yourself.

## Starting a game needs a board

A game (501 or cricket) can only be started, restarted or replayed while a board is connected, the Granboard or the Canaveral ED 900 (see below). Clicking the on-screen board in free play always works.

**Development:** with `npm run dev` a game can be started with or without a board, so you can work on the games without hardware. A note on the page says "Development mode". A production build (`npm run build`, then `npm run preview`) always requires a board.

## Connecting a board

One **Connect board** button serves both boards: the browser's pairing dialog lists Granboards and Canaveral ED 900 boards, and the app picks the right driver from the one you choose. Connecting another board first disconnects the current one.

### Granboard

1. Switch the board on and open the app in Chrome, Edge or Opera. Firefox and Safari do not support Web Bluetooth.
2. Click **Connect board** and choose your board in the browser's pairing dialog.
3. Throw a dart.

The Bluetooth protocol comes from the community-reverse-engineered [`granboard`](https://github.com/keenanlk/granboard-ble-codes) package (MIT). It is not an official Granboard library.

### Canaveral ED 900

1. Wake the board (press the red **next player** button on its front) and open the app in Chrome, Edge or Opera.
2. Click **Connect board** and choose the board, which shows up as `SDB-BT`, in the browser's pairing dialog. Close the Canaveral 900 phone app first, because a board talks to one device at a time.
3. Throw. The board's red **next player** button passes the turn in a game.

The board does not report darts that miss, so press **Next player** (on screen or on the board) after a turn with fewer than 3 darts on the board.

This support is **experimental**. The Bluetooth format comes from what the community project [HomeDarts for Autodarts](https://github.com/Dennis-Otto/homedarts-for-autodarts) documents for boards of the SDBplay app, and it has not been verified here on a real ED 900. If a bed scores wrongly, please report which one.

## Project layout

- `src/darts/geometry.ts`: board dimensions and the pure `hitTest` scoring function
- `src/darts/drawBoard.ts`: canvas drawing
- `src/darts/games/`: pure game rules (`x01.ts`, `cricket.ts`) behind `newGame` / `throwDart` in `index.ts`
- `src/darts/useBoard.ts` (one picker, routes to the right board) and `granboardAdapter.ts`: board connection and Granboard hit conversion
- `src/darts/sdb.ts`, and `sdbConnection.ts`: Canaveral ED 900 (SDBplay protocol) decoder and Web Bluetooth client
- `src/components/DartBoard.vue`: the clickable canvas component
- `src/components/GameSetup.vue` and `GameScoreboard.vue`: game selection and the scoreboards
- `src/App.vue`: page with the board, game panel and connection controls

## License

Licensed under the [PolyForm Noncommercial License 1.0.0](LICENSE). Personal, educational and other non-commercial use is permitted. For commercial use, contact the copyright holder.
