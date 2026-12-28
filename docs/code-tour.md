# Code tour

How the game is put together, and where to go to change something. See [How to play](how-to-play.md)
for the rules, the [plan](plan.md) for milestones, and [Design rationale](DESIGN.md) for implementation decisions.

## The shape of it

```
config.toml ──► src/config.ts ──┐
                                ▼
src/house/ (layout data) ──► src/sim/ (rules, no drawing) ──► src/main.ts (the loop)
                                                                   │
                         src/input/ ──────────────────────────────►│
                                                                   ▼
                              src/render/   src/ui/   src/audio/   (what you see and hear)
```

The one rule that holds it together: **`src/sim/` knows nothing about drawing, sound or the browser.** It
takes a state and the two cats' inputs and returns the next state. Everything else reads that state.

| Folder         | Job                                                                                                                     |
| -------------- | ----------------------------------------------------------------------------------------------------------------------- |
| `src/sim/`     | The rules and the computer opponent. Pure functions, fully unit tested.                                                 |
| `src/house/`   | The house as data, and `toWorld.ts`, which turns it into what the rules need.                                           |
| `src/render/`  | Three.js: the stage, the house and its drawn surfaces, the cats, the bird, the rings, the knockable things, the camera. |
| `src/input/`   | Keyboard, tap-to-move, the on-screen ability button, and `PlayerControl`, which combines them.                          |
| `src/ui/`      | The HTML overlay: scoreboard, mischief list, ability pill, select and result screens.                                   |
| `src/audio/`   | Recorded cat voices and synthesized sound effects played through Web Audio.                                             |
| `src/play/`    | The fixed-step loop (`LocalMatch`) behind the `Match` interface the frame loop uses.                                    |
| `src/net/`     | Room codes and host/guest sessions over Trystero. Game-agnostic; reusable as is.                                        |
| `src/netplay/` | This game's online glue: wire decoders, host and guest matches, smoothing, the lobby.                                   |
| `src/main.ts`  | Loads everything and runs the frame loop.                                                                               |
| `src/victory/` | The winner's scene behind the result card: four short films played in the house.                                        |

## One frame

1. `main.ts` reads the player's input and hands it to the current `Match`. Solo, the other cat's input comes
   from `aiInput`; when hosting, from the friend over the network. A guest does not run steps 2–3 at all: it
   draws the host's snapshots. See [Multiplayer](multiplayer.md).
2. `step` (in `src/sim/step.ts`) advances the rules by 1/60 of a second and returns a new state, with a list
   of `events` for what just happened (a capture, a swat, a treat).
3. `feedback.ts` turns each event into a message and sounds.
4. The views in `src/render/` and `src/ui/` are updated from the state and the frame is drawn.

`step` runs a fixed list of small rules in order (`RULES` in `step.ts`): movement, timers, the bird, hiding,
stealth, swat, napping, capture, scoring, treats, knocking, mischief, and the round clock. Each rule is one function;
closely related rules share a file.

## Common changes

| To change                                     | Edit                                                                                                      |
| --------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| A speed, time, range or score                 | `config.toml`                                                                                             |
| Furniture, walls, nap spots, treats           | `src/house/mainFloor.ts`                                                                                  |
| A mischief-list item                          | The `mischief` list in `src/house/mainFloor.ts`                                                           |
| A new kind of mischief goal                   | `MischiefGoal` in `src/sim/types.ts`, a checker in `src/sim/mischief.ts`                                  |
| A new rule                                    | A new file in `src/sim/`, added to `RULES` in `step.ts`, with tests                                       |
| How the computer cat plays                    | The constants at the top of `src/sim/ai.ts`                                                               |
| What a sound is                               | Its recipe in `src/audio/recipes.ts`                                                                      |
| What is said or played when something happens | `src/feedback.ts`                                                                                         |
| The cats' names                               | `CAT_NAMES` in `src/ui/screens.ts`, the labels in `index.html`, and the `mischief` list in `mainFloor.ts` |
| Online send rates, room code length           | `[net]` in `config.toml`                                                                                  |
| How smooth or snappy online play feels        | `interpolation_delay_seconds` and `prediction_*` in `config.toml`                                         |
| What crosses the wire                         | `src/netplay/wire.ts`, then bump `PROTOCOL_VERSION` in `protocol.ts`                                      |
| How a rug, floor or curtain looks             | Its pattern in `src/render/surfaceFloors.ts` or `surfaceFabrics.ts`                                       |
| Light and shadow                              | `src/render/lighting.ts`                                                                                  |
| Picture quality, fur depth                    | `[graphics]` in `config.toml`                                                                             |
| A victory scene's timing, camera or path      | Its file in `src/victory/`                                                                                |

## The house as data

`mainFloor.ts` describes the main floor in metres, with x running east and z running south toward the camera.

- **Walls** are straight segments. `cutaway` walls are drawn as a low curb so the camera sees over them: the
  south outside wall and every inside wall but the pillar wall behind the island.
  Windows and sliders are drawn as thin, nearly clear panes in white frames, with a lawn around the house
  to see through them to. A `catDoor` is a slider left half open: cats walk through its `to` half.
- **The bird** (`bird` on the floor) names the patio, the door it comes in by, and the perches it lands on.
  `src/sim/bird.ts` runs it; Aragorn's chase follows the nav grid to wherever it is landing.
- **Floors** are rectangles with a material: `wood`, `carpet`, `tile`, `concrete` (the garage),
  `stairwell` (the stairs down) or `sunbeam`.
- **Furniture** has a position, a size, and which way it faces. `prop` names its model in
  `public/assets/house/`, drawn at the size it was made; without one it is a box, a round rug (`round`) or a
  curtain (`pleated`) of the given size. The size is what the rules use
  (see [house props](DESIGN.md#house-props)).
  - `unseen: true` is for the rules only: another model draws it.
  - `blocks: "both"` stops both cats; `blocks: "brother"` lets Arwen under it.
  - `hide: true` makes that footprint a hiding place.
  - `platformHeight` lets cats stand on it (a couch seat, the counter).
- **Nap points, treats and knockables** are positions with a name.

`toWorld.test.ts` checks that every nap point, treat and spawn is reachable, which catches most layout
mistakes.

## The cats on screen

Aragorn (`public/assets/aragorn.glb`) and Arwen (`arwen.glb`) are two builds of one rig with the same ten clips.
`fur.ts` grows their coats (see [cats and fur](DESIGN.md#cats-and-fur)). `catClips.ts` names the clips and
decides when a cat left alone sits down and washes. `leap.ts` works out how high a cat is: leaps onto and off
furniture, and the bounds of a cat with the zoomies. `catView.ts` puts it together: size, stretch, lean, the swat lunge, the crouch while hiding and the stealth fade.

## Checks

```bash
pnpm check
```

This runs the type checker, ESLint, shellcheck, knip, Prettier and the tests. The pre-commit hook runs the same
thing and reports failures, but always lets the commit through; CI is where a failure counts.

- **knip finds dead code:** unused files, exports and dependencies fail the check. What counts as used is in
  `knip.jsonc`; `src/net/index.ts` is listed there because that folder is copied into other projects.
- **Lint is strict on purpose:** functions stay under complexity 15, nesting stays within two levels, and
  numbers get names. The house layout file is the one exception for numbers, because it is a table of
  coordinates.
- **`src/balance.test.ts`** plays six rounds of computer against computer on the real house, from slightly different openings, and fails if
  one cat pulls ahead, or if a cat that starts late cannot catch up. Run it after changing speeds, capture rates or the layout.

## Play-testing by script

In the browser console, `window.catsGame` exposes three helpers:

- `catsGame.snapshot()` returns the current player and rules state.
- `catsGame.fastForward(seconds, input)` runs the rules ahead with a fixed input, for example
  `catsGame.fastForward(5, { move: { x: 1, z: 0 }, swat: false, stealth: false })`. Solo games only; it does
  nothing while hosting or joining a friend's room.
- `catsGame.playVictory(name)` shows a winner's scene without playing a round: `"tuna"`, `"sparrow"`, `"peek"` or
  `"bathroom"`. Reload the page to get the menu back.
