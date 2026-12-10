# Battle of the Death

A stickman fighting game that runs in the browser. Pick a fighter, use their abilities, and be the last stick standing.

**Play it: https://cory56626-art.github.io/NewREPO/** (works on phones too).

## Modes

- **Fight**: you against the CPU (Easy, Normal, Hard or Insane).
- **Watch & bet**: two CPUs fight. Bet your coins on who wins; a correct bet pays double.
- **2 players**: two people on one keyboard.

Each match is best of three rounds, 99 seconds per round.

## Fighters

**Steve, the Blocky Brawler.** Slow and sturdy, with the longest sword reach.
- Attack: 3-hit sword combo; spin slash in the air.
- TNT Toss: lobbed TNT that bounces. Hit it back to return it.
- Block Wall: a wall of blocks (in mid-air, a block to stand on).
- Bow Shot: an aimed arrow.
- Ultimate, Anvil Rain: eight anvils box the opponent in, and each landing sends out a shockwave.

**Goku, the Saiyan Speedster.** The strongest fighter on the roster.
- Attack: 4-hit punch and kick combo; flying kick in the air.
- Down + Attack: Dragon Fist, a rising uppercut. Attack while running: Meteor Rush. Down + Attack in the air: Meteor Smash.
- Ki Blast: three quick energy shots.
- Instant Transmission: teleports behind you and kicks.
- Transform: Super Saiyan for 15 seconds. Use it again while golden for Super Saiyan Blue.
- Passive, Ultra Instinct: once a round, when he is nearly beaten, his body starts dodging and countering on its own.
- Ultimate, Kamehameha: a beam. If two beams meet, mash to win the beam clash.

**Naruto, the Knucklehead Ninja.** Triple jump, clones everywhere.
- Attack: 4-hit combo ending in a launcher; dive kick in the air.
- Shadow Clones: two clones (three in Nine-Tails mode) that rush in and fight.
- Rasengan: dashes in and drills a chakra sphere into you.
- Substitution: a counter stance. Hit him and you hit a log while he appears behind you.
- Passive, Nine-Tails Chakra: once a round, when he is nearly beaten, a chakra cloak that heals and powers him up.
- Ultimate, Rasenshuriken: a wind-blade orb that curves toward you and bursts into a vortex.

**Luffy, the Rubber Pirate.** Hits from across the stage.
- Attack: stretchy jabs into the Gum-Gum Pistol; Gum-Gum Stamp in the air.
- Gum-Gum Gatling: 15 punches in under a second.
- Gum-Gum Rocket: slingshots himself across the stage.
- Gear Second: pink skin and steam; faster and 30% stronger for 13 seconds.
- Passive, Rubber Body: half damage from explosions, anvils and wall splats.
- Ultimate, King Kong Gun: a fist the size of a car.

The ultimate meter fills over time, and faster when you deal or take damage. Its button glows when it is ready.

The CPU reads your attacks: depending on the difficulty it blocks or counters what it sees coming, punishes whiffs, uppercuts jump-ins, dodges projectiles and saves its ultimate for an opening.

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
- `js/entities.js`: blocks, TNT, arrows, anvils, ki blasts and beams. Fighter-specific objects (clones, the Rasenshuriken, the King Kong Gun fist) live in their fighter's file.
- `js/ai.js`: the CPU player.
- `js/stages.js`: the three arenas.
- `js/hud.js`, `js/fx.js`, `js/audio.js`, `js/input.js`: HUD, particles, synthesized sound, keyboard and touch input.

### Adding a fighter

Copy `js/characters/steve.js`, change the look, stats and moves, and add it to `ROSTER` in `js/characters/index.js`. The select screen, HUD, touch buttons and CPU pick it up from there.
