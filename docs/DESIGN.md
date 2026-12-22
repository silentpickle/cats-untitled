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

## Zoomies and leaps

Speed is a rule and height is a picture. A cat's `zoom` lives in the game state, so the computer cat, the
host and the guest's prediction all run at the same speed. `moveOneCat` builds it up and drops it. Leaps are
worked out in the view from the floor height under and just ahead of the cat, because nothing in the rules
depends on height; keeping it out of the state leaves the wire format and collisions flat.

Top speed (`speed` x `boost`) has two limits. In one step a cat must cover less than `WALK_ARRIVE_METRES`, or
it runs past a tapped spot and turns back. The guest's prediction dead zone must cover the distance run between
a sent input and a snapshot (see [multiplayer](multiplayer.md#design-choices-worth-keeping)).
See [movement](../src/sim/movement.ts), [the leap](../src/render/leap.ts) and
[zoom tests](../src/sim/zoom.test.ts).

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
