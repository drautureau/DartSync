---
name: dartboard-geometry
description: Rules for changing dartboard scoring, hit-testing or drawing in src/darts. Use when editing geometry.ts, drawBoard.ts, DartBoard.vue, or adding game modes (501, cricket) that depend on scores.
---

# Dartboard geometry

- Scoring lives in `src/darts/geometry.ts` as pure functions (no Vue, no DOM). Game rules (501, cricket, checkouts) belong in new pure modules under `src/darts/`, not in components.
- Coordinates: board center is (0,0), y grows downward, units are mm. Radii (mm): bull 6.35, outer bull 15.9, treble 99–107, double 162–170, board incl. numbers 225.
- Sector order clockwise from top: 20,1,18,4,13,6,10,15,2,17,3,19,7,16,8,11,14,9,12,5. Sector 20 is centered on top, so boundaries sit at ±9° offsets.
- `drawBoard.ts` and `hitTest` must use the same constants (`RADII`, `SECTORS`). Never duplicate numbers.
- `DartHit.score` is the final points for the dart (bull = 50, outer bull = 25, miss = 0).

## When changing behavior

1. Write or update the test in `src/darts/__tests__/geometry.spec.ts` first (use the `polar(deg, r)` helper).
2. Cover boundaries: exactly on ring edges and sector edges.
3. Then run the `verify-change` skill.
