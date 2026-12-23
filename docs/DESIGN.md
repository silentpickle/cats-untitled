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

## Claims run out

A claim ends a set time after its owner last napped on the spot (`claim_seconds` in
[`config.toml`](../config.toml)). Owned spots pay from anywhere, so with permanent claims a cat that got
ahead stayed ahead: its rival could only win spots back one at a time while the rest kept paying. Now a
large lead has to be kept up by going back, and both cats always have free spots to go for. Napping on
your own spot renews it in full, so holding a favourite is still a choice. The length was picked from
computer-against-computer rounds in which one cat starts 45 seconds late: much longer and the late cat
never catches up, much shorter and most of the house is unclaimed. See
[the rule](../src/sim/capture.ts) and [the catch-up test](../src/balance.test.ts).

## A beatable computer

The computer never hesitates, so at full strength people lost every round to it. After each claim it now
sleeps for a while (`computer_nap_seconds` for each cat in [`config.toml`](../config.toml)), which slows it
down in a way that suits a cat and leaves it open to being swatted or robbed. The nap is added where the
computer stands in for a player, not in the decision code, so the cats' own balance is still tested at
full strength. Aragorn's nap is longer because a person playing Arwen has the harder job. The lengths
come from rounds against a stand-in for a casual player. See
[the computer player](../src/play/localMatch.ts) and [the difficulty test](../src/play/difficulty.test.ts).

## Loading

The menu is in `index.html`, so it shows before the house has loaded. Its buttons stay disabled, with a
message, until the first frame is drawn. That includes one draw of the whole house with culling off;
otherwise the browser uploads the off-screen rooms just after a cat is picked and the game freezes. See
[the menu state](../src/ui/loading.ts) and [the stage](../src/render/stage.ts).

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
