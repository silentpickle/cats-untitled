# Design rationale

See the [code tour](code-tour.md) for the module map, the [plan](plan.md#decisions) for the original
project decisions, and the [multiplayer guide](multiplayer.md#design-choices-worth-keeping) for
the transport and snapshot design.

## House layout and navigation

The floor plan and photos set the house layout. Traversability sets the final widths of narrow
passages. The den slider spans 2 m (1.9 m on the plan), leaving a row of walkable cells through
its open half for Aragorn. The hall to the bedroom wing is 1.1 m wide (0.95 m on the plan), and
the kitchen openings were widened for the same cat. The patio extension moved the north grid
origin from −0.70 m to −1.95 m, a shift of five 0.25 m cells that kept the indoor cell centres
aligned. See [the layout](../src/house/mainFloor.ts), [wall collision](../src/house/toWorld.ts)
and the [reachability tests](../src/house/toWorld.test.ts).

Navigation chooses the nearest local walkable cell before checking whether it can reach the goal.
This keeps a cat pressed against furniture from trying to rejoin the path across a wall. The
whole-floor fallback applies when the local search contains zero walkable cells, as can happen
with a cat placed inside furniture. See [distance fields](../src/sim/distanceField.ts) and
[navigation tests](../src/sim/nav.test.ts).

## Simulation rule order

Movement runs first so later rules can use the updated positions. The bird can react on the same
step Aragorn comes in from the patio. Timers run before swats so a fresh stun or swat cooldown
gets its full duration. Mischief follows the rules that emit its events, and the round clock runs
last so the final step can still score. See [the rule list](../src/sim/step.ts).

## Tap-to-move

The camera is angled, so the click ray crosses the floor and a raised nap ring at different spots.
The picker tests the ray at each ring's own height, then uses the floor hit when it finds no ring.
That lets players tap the visible ring on the couch or counter. See [the picker](../src/input/tapGoal.ts)
and [picker tests](../src/input/tapGoal.test.ts).

## Floor rendering

Floor patches share height zero. The renderer draws them first in layer order, so each patch paints
over the earlier ones. A previous approach stacked the patches a few millimetres apart and lifted
the top layers above rugs and translucent nap rings, which flickered in and out of view. The floor
material uses an always-passing depth test with depth writes enabled to keep geometry below the
floor hidden. Texture coordinates use house-space metres so planks and tiles line up across
adjacent patches. See [the house renderer](../src/render/houseView.ts).

## Audio startup and fallback

Audio starts from a user gesture. The sound board creates or resumes the audio context, then
loads the cat recordings on its first unlock. During loading, sampled one-shots such as meows and
the hiss wait for the result. Purring can start on synthesized noise right away and cross-fade to
the recorded loop once available. Expected fetch or decode failures leave the synth recipes
available, including for one-shots that were waiting. The default loader fetches and decodes the
recordings as a single batch. See [sound playback](../src/audio/soundBoard.ts),
[sample loading](../src/audio/samples.ts), and [sound board tests](../src/audio/soundBoard.test.ts).

## Matchmaking relays

Ported from word-fight (`~/test_qwen/wordfighter`, docs/two-player.md#relays), which hit this first.

- **A fixed relay list.** Trystero picks five relays from its built-in Nostr list, seeded by the app id, so
  every page of one app always uses the same five. A probe on 2026-12-14 found 13 of the 29 built-in relays
  dead, refusing or silent, which showed up as "WebSocket ... failed" and "rate-limited" noise and left two
  browsers meeting through a shared relay by luck. `relay_urls` in `config.toml` lists relays that delivered
  every round in two probes an hour apart, and every page uses all of them. Empty falls back to Trystero's
  list. To check the list, run word-fight's `npm run probe-relays` (it probes any relay, not only its own).
- **A room password.** `room_password` is passed to `joinRoom`, so a relay operator cannot rebuild the
  handshake key from the app id and room code alone. It ships in the page, so it is not a secret. Changing
  it splits players on the old page from those on the new one, as a protocol bump does.
- **Passive host.** The host joins its room passively: it listens and announces nothing until the guest
  announces, and falls quiet again after the guest leaves. A host waiting in the lobby sends the
  volunteer relays nothing instead of an announcement to each relay every minute. The guest announces.
- **Leave with the page.** On `pagehide` the open room is left, so the friend and the relays hear at once;
  a page restored from the back-forward cache reloads instead of resuming a closed room.
