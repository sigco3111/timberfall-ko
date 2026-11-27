# three-avbd, vendored

- Source: https://github.com/sbobyn/three-avbd at commit `cd3ce901557aa9cf4f7ede489fac385971d383ea`
  (2026-10-24; the 0.4.0 release candidate), copied from a clone of that
  repository. npm `three-avbd` is published up to 0.3.0.
- Copied unmodified: `src/lib`, `src/avbd3d`, `src/avbd2d`, `LICENSE`, `THIRD_PARTY_NOTICES.md`, `README.md`.
- MIT, © 2026 Steven Bobyn. Third-party parts (avbd-demo2d/3d ports, MIT © Chris Giles; box2d-lite,
  MIT © Erin Catto; three.js, MIT) are listed in `THIRD_PARTY_NOTICES.md`.
- The game imports it through Vite aliases (`vite.config.ts`): `three-avbd` → `src/lib/index.ts`,
  `three-avbd/advanced` → `src/lib/advanced.ts`. The build ships `LICENSES/three-avbd-LICENSE.txt` and
  `THIRD_PARTY_NOTICES.md` (from `public/`).
- The game writes weld thresholds into the solver's joint records after settling
  (`src/physics/structure.ts`, through `three-avbd/advanced`'s layout constants); no library file is changed.
