# DartSync

[![CI](https://github.com/drautureau/DartSync/actions/workflows/ci.yml/badge.svg)](https://github.com/drautureau/DartSync/actions/workflows/ci.yml)

A clickable dartboard web app built with Vue 3, TypeScript and Vite. Click the board to throw a dart and see the score, or connect a Granboard 3s and have your real throws appear on screen.

## Features

- Canvas-drawn dartboard with standard dimensions and sector order
- Click to throw: scores singles, doubles, trebles, outer bull (25) and bullseye (50)
- Hover highlights the segment under the cursor
- Running score total and throw history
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
| `npm run type-check` | Type-check with `vue-tsc` |
| `npm run build` | Type-check, then build for production into `dist/` |

## Connecting a Granboard

1. Switch the board on and open the app in Chrome, Edge or Opera. Firefox and Safari do not support Web Bluetooth.
2. Click **Connect Granboard** and choose your board in the browser's pairing dialog.
3. Throw a dart.

The Bluetooth protocol comes from the community-reverse-engineered [`granboard`](https://github.com/keenanlk/granboard-ble-codes) package (MIT). It is not an official Granboard library.

## Project layout

- `src/darts/geometry.ts`: board dimensions and the pure `hitTest` scoring function
- `src/darts/drawBoard.ts`: canvas drawing
- `src/darts/useGranboard.ts` and `granboardAdapter.ts`: Granboard connection and hit conversion
- `src/components/DartBoard.vue`: the clickable canvas component
- `src/App.vue`: page with the board, score list and connection controls

## License

Licensed under the [PolyForm Noncommercial License 1.0.0](LICENSE). Personal, educational and other non-commercial use is permitted. For commercial use, contact the copyright holder.
