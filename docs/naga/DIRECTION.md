# Gua Naga: the cinematic version

One sentence: a hand-painted mountain at dusk, lit like a film, where every tap makes the hill answer.

The look aims for the finish of the best stylised fantasy games: painterly surfaces under bold light, crisp silhouettes, rich value contrast, effects with designed shapes rather than noise. It is our own. Never copy a character, logo, icon, frame, layout or typeface of another game or company, and never name one in code, copy or assets.

## What must stay
- The theme: dragons, three caves (ruby, honey, violet), watercolour pigment. The brushwork stays; the light on it changes.
- Rules, wording, card values, `engine.ts`, `cards.ts`, `ai.ts`, `types.ts`: untouched.
- The board: three ledges, four spaces each, path stones, camp. Same positions and same camera fit (`spaceAt`, `stoneAt`, ...), so every button still lands.
- Rotate, zoom and drag by finger, always, also while effects play. Effects never block a tap.
- Our five cats as the players. Plain English copy, sentence case, no exclamation marks except winning.
- Kucing Jeli and Tangga Lotong keep their look. Change shared files only if you own them.

## Light
Key light warm and low from the left, cool violet fill, a strong rim that cuts figures out of the ground. Each cave mouth glows from inside in its own colour and spills onto the floor. The time of day follows the rounds: 1 dawn (rose, mist), 2 golden day, 3 dusk (amber to violet), 4 night (deep indigo, moon rim, lanterns and crystals carry the picture).

## Colour
Night `#171226`, aubergine `#2A1F3D`, plum `#43305E`, parchment `#F3E6CC`, ink `#1C1424`, gilt `#E9B85C` with light `#FFE7A8` and shade `#8C5A22`. Ruby `#E0455E`, honey `#F2A52E`, violet `#9468E0`, teal (dragon cards) `#2F9C98`. Gilt is for what matters now; never for everything at once.

## Motion
The player got dizzy from an earlier game: strong looping motion, a camera that moved by itself, bouncing popups. So:
- Big motion only as the answer to something that happened. It has anticipation (60 to 120 ms), a hit, and a settle, and it is over in under a second.
- At rest: breathing, a blink, an ear or tail now and then, slow motes, a flicker of light. Nothing pulses, bobs, bounces or spins on a loop. No screen shake. The camera never moves by itself except one push-in of at most 3 % on a large arrival, eased back.
- UI uses timings with strong ease-out, no springs that overshoot more than once. Exits are quicker than entrances.
- Reduce Motion (and `calm`): fades and light only.

## Budget
60 frames a second on an iPhone 12, 30 at rest. Whole scene under 150 draw calls and 250k triangles, under 500 live particles, no float textures, no extensions, WebGL2 through expo-gl. Never write to a missing uniform (use the `set` helper: expo-gl on iOS overwrites location 0). Upload textures as raw bytes. No allocation per particle per frame. New binary assets together under 6 MB. No new npm packages.
