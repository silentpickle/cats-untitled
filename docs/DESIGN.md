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

## House props

Furniture has two halves that never mix. `size`, `pos`, `blocks` and `platformHeight` are what the rules read;
`prop` names the model that is drawn, at the size it was made. The first house stretched a stock kit to fill
each footprint, which bent proportions and tied looks to collisions. Where one model covers several footprints
(the island, the cat tree) the footprints are marked `unseen`. A recorded copy of the rules' view of the house
([test](../src/house/rulesLayout.test.ts)) proves that restyling a room leaves the game alone.

Nothing in the house moves, so the models are joined at load into one mesh per finish (roughness, metal, glow,
texture), with each part's colour carried on its corners. Drawing sixty pieces one by one would cost hundreds of
draw calls, repeated for shadows. Parts named `granite` take the game's own pattern, laid in house metres so it runs
unbroken from one counter to the next. See [props](../src/render/props.ts).

## Cats and fur

Both cats start from one hand-modelled, anatomically true house cat, reshaped by a single Blender script into a big
tomcat and a small slim sister, so they share a skeleton and clip names and differ in build. Cats invented by
script from round shapes kept coming out as toys; a real cat's skull, shoulders and hocks do not. Bones never
stretch, and correcting shapes fill out the skin where a leg folds, so the game's own squash and stretch stays small.

Fur is drawn by the game as shells: the body repeated a little further out each time and cut into fine hairs that
lie along the coat. That gives a soft outline that bends with the skeleton, which fur cards or a texture would not.
Hair length is painted into the model's vertex colours and its direction into `_FLOW`. A black cat is seen by its
gloss, so the light runs across the combed hair rather than off the body, plus a faint rim that lifts it off a dark
floor. Hairs thinner than a pixel would flicker, so with distance they gather and close into a smooth coat. Shells
are hidden while a cat fades in stealth, because stacked see-through layers would add up to a solid cat.
See [fur](../src/render/fur.ts) and [the cat view](../src/render/catView.ts).

## Picture quality

Contact shadows, glow and deep fur cost more than a phone can spare. `[graphics] quality = "auto"` starts phones
and tablets on `low`, and drops a computer to `low` if it averages under `min_fps`. It never climbs back: that
would bring the slowness back and the picture would flicker between the two. Tone mapping is the neutral curve,
because a filmic one crushes blacks and the cats lose their faces.
See [quality](../src/render/quality.ts) and [effects](../src/render/effects.ts).

## Victory scenes

A win plays a short scene behind the result card: Aragorn claims a tin of tuna or bears a sparrow on his head;
Arwen peeks over the big bed or strolls into an occupied bathroom. A tie keeps the plain card.

- **In the house, not a separate stage.** The rooms, light, fur and shadows are already loaded, and the joke is that it
  is their home. The camera gets a long lens from where the game's own camera would be, and its near plane cuts away
  the wall, door or tub it looks through.
- **Drawing only.** A scene starts when the round is over, reads no input and never touches the rules or the wire. Which
  of the two plays comes from the winner's final score, which both players online already have.
- **Clips where the body matters, code where the house does.** Poses that a real cat must get right (a paw on the lid,
  a cheek along a shin) are clips in each cat's model. Paths, timing, the bird's flight and the camera are code.
- **The cat plays the bathroom mirrored.** The rub clip leans to her left and the shin is on her right.

See [the show](../src/victory/show.ts) and the scenes beside it.

## Audio startup and fallback

Audio starts from a user gesture. The sound board creates or resumes the audio context, then
loads the cat recordings on its first unlock. During loading, sampled one-shots such as meows and
the hiss wait for the result. Purring can start on synthesized noise right away and cross-fade to
the recorded loop once available. Expected fetch or decode failures leave the synth recipes
available, including for one-shots that were waiting. The default loader fetches and decodes the
recordings as a single batch. See [sound playback](../src/audio/soundBoard.ts),
[sample loading](../src/audio/samples.ts), and [sound board tests](../src/audio/soundBoard.test.ts).
