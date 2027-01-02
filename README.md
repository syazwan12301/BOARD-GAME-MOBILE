# Papan

A shelf of board games for iPhone and iPad. Four games so far:

- **Kucing Jeli**: furry cats with wobbly bodies that push each other around a board.
- **Tangga Lotong**: 2 to 4 cats stack bricks and arches into a jungle palace that a leaf monkey likes to sit on.
- **Gua Naga**: 2 to 5 cats dig three caves, fill them with dragons and explore them.
- **Ular Tangga**: snakes and ladders on a patchwork quilt, for 2 to 4 cats.

Five more games are listed on the home screen as coming soon.

## Run it

```sh
npm install
npx expo start        # scan the QR code with Expo Go, or press i on a Mac with Xcode
npm test              # rules and bot tests
npm run typecheck
```

## Build for iOS 27

The app is on Expo SDK 58. `eas.json` uses the `sdk-58` image, which compiles with Xcode 27 and the iOS 27 SDK.

```sh
npx eas-cli@latest build --platform ios --profile production
```

Set your own `ios.bundleIdentifier` in `app.json` before the first build.

## Where things are

| Path | What |
| --- | --- |
| `docs/RULES.md` | Game rules |
| `src/games/kucing/engine.ts`, `ai.ts` | Rules and bot, pure TypeScript |
| `src/games/kucing/three/` | Real-time 3D: soft-body physics, short plush coat shader, baked meshes |
| `src/games/kucing/ui/` | Board, trays, animation timing |
| `src/games/tangga/` | Tangga Lotong, laid out the same way: `engine.ts`, `ai.ts`, `three/`, `ui/` |
| `src/games/naga/` | Gua Naga: `cards.ts` (the deck), `engine.ts`, `ai.ts`, `three/`, `ui/` |
| `src/games/ular/` | Ular Tangga: `board.ts` (ladders and snakes), `engine.ts`, `three/` (every shape but the kitten is made in code), `ui/` |
| `src/three/SceneView.tsx` | The view that runs every 3D scene |
| `src/home/games.ts` | The coming-soon list |
| `scripts/turntable.mjs <tmpDir>` | Renders both cats from four sides to check anatomy |
| `scripts/bake-cats.mjs` | Rebuilds the cat meshes |
| `scripts/render-assets.mjs <tmpDir>` | Rebuilds cat stills, icon and splash from the 3D scene |
| `scripts/make-sounds.mjs` | Rebuilds the sound effects |
| `scripts/sim.ts`, `scripts/sim-tangga.ts` | Bot against bot, to check balance |
| `scripts/bake-tower.mjs` | Rebuilds the bricks, sprouts and animals of Tangga Lotong |
| `scripts/bake-naga.mjs`, `scripts/bake-props.mjs`, `scripts/render-naga.mjs` | Rebuild the dragons, hill and scenery of Gua Naga, and the pictures on its cards |
| `scripts/make-naga-sounds.mjs` | Synthesise every sound of Gua Naga (needs ffmpeg) |
| `scripts/preview-dragons.mjs`, `scripts/preview-vfx.mjs` | Contact sheets of the dragons' acts and of the effects |
| `docs/naga/` | How Gua Naga should look, move and sound |
| `scripts/preview-tower.mjs <tmpDir> [turns] [yaw] [--art]` | Renders a palace; `--art` rebuilds its home screen picture |
| `scripts/render-ular.mjs <tmpDir> digits\|hero\|board\|step` | The numbers on the quilt, the home screen picture, and previews of Ular Tangga |
