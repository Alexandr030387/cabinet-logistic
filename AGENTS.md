## Dispatch architecture
- Keep local React state shared across scheduler and installer views; no persistence or auth in the MVP, so reload intentionally resets mock data.
- Keep coordinate calculations in `src/lib/geoMath.ts` and dispatch heuristics in `src/lib/autoScheduler.ts` so heavier optimizers can replace them independently.
- Use a pure SVG coordinate canvas without mapping libraries or external map APIs; coordinate-based travel is an estimate, not road navigation.

