---
name: verify-change
description: Run the project's checks (type-check, unit tests, build) after any code change and report results. Use before finishing or committing changes to this dartboard app.
---

# Verify change

Run from the project root, in order, stopping at the first failure:

1. `npm run type-check` – `vue-tsc --build`
2. `npm test` – Vitest (`src/**/__tests__/`)
3. `npm run build-only` – Vite production build (skip if only tests or docs changed)

Report each step as pass/fail with the relevant error output. Do not claim success if a step was skipped or failed.

Notes:
- `__tests__` folders are excluded from `tsconfig.app.json`, so type errors in test files are not caught by step 1.
- A dev server may already be running; never stop one you did not start.
