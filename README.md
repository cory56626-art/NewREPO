# Battle of the Death

A stickman fighting game that runs in the browser. Pick a fighter, use their abilities, and be the last stick standing.

**Play it: https://cory56626-art.github.io/NewREPO/** (works on phones too).

## Modes

- **Fight**: you against the CPU (Easy, Normal, Hard or Insane).
- **Watch & bet**: two CPUs fight. Bet your coins on who wins; a correct bet pays double.
- **2 players**: two people on one keyboard.

Each match is best of three rounds, 99 seconds per round.

## Fighters

| | Steve | Goku |
|---|---|---|
| Style | Slow, heavy, builds the arena | Fast combos, flies around |
| Attack | 3-hit sword combo, spin slash in the air | 4-hit punch and kick combo, flying kick |
| Ability 1 | **TNT Toss**: lobbed TNT that bounces. Hit it back at him to return it | **Ki Blast**: three quick energy shots |
| Ability 2 | **Block Wall**: builds a wall of blocks (in mid-air, a block to stand on) | **Instant Transmission**: teleports behind you and kicks |
| Ability 3 | **Bow Shot**: an arrow aimed at you | **Super Saiyan**: golden hair, 30% more damage and extra speed for 11 seconds |
| Ultimate | **Anvil Rain**: seven anvils drop from the sky | **Kamehameha**: a beam. If both Gokus fire at once, mash to win the beam clash |

The ultimate meter fills over time, and faster when you deal or take damage. Its button glows when it is ready.

## Controls

**Phone / tablet**: drag the stick to move, flick it up to jump. Hold HIT to keep attacking. The round buttons are the abilities; the big one is the ultimate.

**Keyboard (1 player)**: WASD or arrow keys to move, W/Up to jump (twice for a double jump), S/Down to guard or drop through platforms. J attack, K L U abilities, I ultimate (or Z, X C V, B). Esc pauses.

**Keyboard (2 players)**:
- Player 1: WASD, F attack, G H R abilities, T ultimate.
- Player 2: arrow keys, Numpad 1 attack, 2 3 4 abilities, 5 ultimate. On a laptop: `,` attack, `.` `/` `;` abilities, `'` ultimate.

## Run it

No build step and no dependencies. Serve the folder over HTTP, because ES modules do not load from `file://`:

```sh
python3 -m http.server 8000
# then open http://localhost:8000
```

## Publish on GitHub Pages

This repo's GitHub Pages site is built from the `fnaf-verse-interactive-5513969651858106394` branch, which holds the same game files. To publish a change, push it to that branch as well, or point **Settings → Pages** at the default branch so only one branch matters.

## Code layout

- `js/game.js`: the match. Rounds, hits, the camera, the ultimate cutscene, beam clashes, K.O.s.
- `js/fighter.js`: movement, physics, moves, hitboxes.
- `js/stickman.js`: the skeleton, poses and ragdoll.
- `js/characters/`: one file per fighter. Moves, abilities and their CPU tactics.
- `js/entities.js`: blocks, TNT, arrows, anvils, ki blasts and beams.
- `js/ai.js`: the CPU player.
- `js/stages.js`: the three arenas.
- `js/hud.js`, `js/fx.js`, `js/audio.js`, `js/input.js`: HUD, particles, synthesized sound, keyboard and touch input.

### Adding a fighter

Copy `js/characters/steve.js`, change the look, stats and moves, and add it to `ROSTER` in `js/characters/index.js`. The select screen, HUD, touch buttons and CPU pick it up from there.
