# Working on the cinematic Gua Naga

Read `AGENTS.md`, `docs/naga/DIRECTION.md`, `src/games/naga/fx/moments.ts`, then the files you own. Contracts between parts are the exported names and types in `fx/moments.ts`, `fx/sound.ts`, `three/rig.ts`, `three/vfx.ts`, `ui/Cinema.tsx`, `ui/night.ts`. Fill them in; keep their signatures. You may add optional fields. If you must change one, say so clearly in your report.

- Work only in your own checkout, only in the files you own. Commit to your own branch. Never push, never touch another checkout, never change dependencies.
- No picture, sound, font, model or text from other games. Everything is made by our own scripts and committed with the script.
- Comments and copy: plain, short, in the style already there. No model or vendor names in code or commits other than the attribution lines you are given.
- Look at what you make. Render it, open the picture, be hard on it, improve it, at least three rounds. Compare with the finish of the best stylised games, not with what was there before. Software WebGL in the browser is slow: a frame time there says nothing about a phone.
- Commands finish in about a minute; run independent ones at the same time. The machine has 4 cores shared by six people, so one browser at a time each. Playwright: `require('playwright')` through `createRequire('/')`, Chromium flags as in `scripts/render-naga.mjs`.
- Before you finish: `npx tsc --noEmit`, `npx eslint src`, and `npm test` pass; commit; clean up nothing you did not make.
- Report in under 400 words: what you built, files, how to call it, budgets (draw calls, triangles, bytes), what you saw when you looked, what is unfinished or untested. Say plainly what does not work.
