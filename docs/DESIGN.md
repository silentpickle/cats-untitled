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

The fireplace wall is north, so the camera, which looks north, faces it. Walls inside the house are low
curbs so the camera sees over them; only the pillar wall behind the island is full height. The outside
walls are full height except the south one, which is cut away. The basement is not built, so the stairs are
scenery: each step is drawn a shade darker so the well reads as going down, and cats can look in but not
walk down.

## Simulation rule order

Movement runs first so later rules can use the updated positions. The bird can react on the same
step Aragorn comes in from the patio. Timers run before swats so a fresh stun or swat cooldown
gets its full duration. Mischief follows the rules that emit its events, and the round clock runs
last so the final step can still score. See [the rule list](../src/sim/step.ts).

What a cat may do is settled once per step, before any rule runs, in
[`effectiveInputs`](../src/sim/status.ts): a stunned cat does nothing, a fleeing or bird-chasing cat is
steered by the rules, and each cat keeps only its own ability. The rules themselves never check who is
allowed to swat or vanish.

A round is won on whole points, as the scoreboard shows them. Fractions decide nothing, so two scores that
read the same are a tie. See [the round clock](../src/sim/round.ts).

## Movement and collision

A cat is a circle on a flat floor. Each move is split into x, then z, so a blocked axis does not stop the
other and cats slide along walls. Long moves are cut into pieces no longer than the cat's radius, so a slow
frame cannot carry it through a thin wall. Furniture a cat already overlaps does not block it: a cat put
down in a bad spot can walk out instead of being frozen there. The host's rules and the guest's prediction
of its own cat share `moveOneCat`, which is what keeps the two in agreement. See
[movement](../src/sim/movement.ts).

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

The numbers that shape how the computer plays (how far it goes for a treat, when Arwen feels threatened) are
constants at the top of [the computer's code](../src/sim/ai.ts), not settings, because they are its style
and not rules of the game. The nap is a setting because it is the difficulty.

## Loading

The menu is in `index.html`, so it shows before the house has loaded. Its buttons stay disabled, with a
message, until the first frame is drawn. That includes one draw of the whole house with culling off;
otherwise the browser uploads the off-screen rooms just after a cat is picked and the game freezes. See
[the menu state](../src/ui/loading.ts) and [the stage](../src/render/stage.ts).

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

Keys win over a tapped spot and cancel it. A swat cancels it too: a cat that was just batted does not wander
back toward the place it was sent from. A tap on a spot the cat cannot get to (inside furniture, outside,
behind a closed door) becomes the nearest spot it can, so the cat never pushes at something in its way. See
[the player's controls](../src/input/playerControl.ts) and [walking to a spot](../src/sim/walkTo.ts).

## Camera

On tall, narrow screens the camera backs off so more of the room fits across, but only up to a limit: any
further and the house becomes a small band in the middle of the screen. See
[the camera](../src/render/followCamera.ts).

## Floor rendering

Floor patches share height zero. The renderer draws them first in layer order, so each patch paints
over the earlier ones. A previous approach stacked the patches a few millimetres apart and lifted
the top layers above rugs and translucent nap rings, which flickered in and out of view. The floor
material uses an always-passing depth test with depth writes enabled to keep geometry below the
floor hidden. Texture coordinates use house-space metres so planks and tiles line up across
adjacent patches. See [the house renderer](../src/render/houseView.ts).

## Glass and walls

Panes draw after everything else and always in the same order, so they never trade places with the nap
rings from frame to frame. They do not write depth, so whatever is behind them (the yard, a cat on the
patio) still shows. No two faces share a plane, which would flicker: plain walls overlap their neighbours to
fill corners, windows and doors stop short of the next wall and sit a hair thinner, and each pane is tucked
half a frame inside its frame. See [the house renderer](../src/render/houseView.ts).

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

Both cats start from one realistic cat that we generated, rebuilt by script into a big tomcat and a small slim sister,
so they share a skeleton and clip names and differ in build. Cats invented by script from round shapes kept coming out
as toys; a real cat's skull, shoulders and hocks do not. Bones never stretch, so the game's own squash and stretch
stays small.

Fur is drawn by the game as shells: the body repeated a little further out each time and cut into fine hairs that
lie along the coat. That gives a soft outline that bends with the skeleton, which fur cards or a texture would not.
Hair length is painted into the model's vertex colours and its direction into `_FLOW`. A black cat is seen by its
gloss, so the light runs across the combed hair rather than off the body, plus a faint rim that lifts it off a dark
floor. Hairs thinner than a pixel would flicker, so with distance they gather and close into a smooth coat. Shells
are hidden while a cat fades in stealth, because stacked see-through layers would add up to a solid cat.
See [fur](../src/render/fur.ts) and [the cat view](../src/render/catView.ts).

## Assets anyone may copy

This repository and the web page both hand out the raw files, so an asset is only here if anyone may copy it: our own
work, or a licence that allows passing on loose files. "Royalty free" usually does not; the first realistic cats were
replaced for that reason. No real brand names on props either. Every file's origin is in [the credits](credits.md).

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

Sound can only start from a tap or click. A solo round starts from one; an online round starts from the
network, so the taps that open or join a room start the sound instead. Only failures to fetch or decode count
as expected; anything else is a bug and is thrown.

## Sound design

Every sound but the cats' voices is a recipe: data that [the scheduler](../src/audio/schedule.ts) turns into
a flat list of voices with absolute times. That step never touches Web Audio, so the tests can check every
sound. They hold the recipes to a gentle range: no pitch that rumbles or shrills, no attack fast enough to
click, and peaks that stay under full scale when sounds overlap. A limiter catches the rest. Noise may peak
higher than a tone because its filter takes most of it away. The limits are in
[the recipe tests](../src/audio/recipes.test.ts).

Aragorn is the big cat, so his recorded meow is slowed into a deeper voice. Arwen's is a tiny mew: a short
snip of a kitten, low-passed so it never screeches, raised a little and kept quiet.

The synthesized purr is looped brown noise, low-passed, pulsed at the rate of a real purr and swelled slowly
like breathing. Both purrs fade in and out so they never click, and the noise loop is tilted so its ends
meet, or it would tick once a loop. See [the purr](../src/audio/purr.ts) and
[the noise](../src/audio/noise.ts).

## Matchmaking relays

Ported from word-fight (`~/test_qwen/wordfighter`, docs/two-player.md#relays), which hit this first.

- **A fixed relay list.** Trystero picks five relays from its built-in Nostr list, seeded by the app id, so
  every page of one app always uses the same five. A probe on 2026-12-14 found 13 of the 29 built-in relays
  dead, refusing or silent, which showed up as "WebSocket ... failed" and "rate-limited" noise and left two
  browsers meeting through a shared relay by luck. `relay_urls` in `config.toml` lists relays that delivered
  every round in two probes an hour apart, and every page uses all of them. One of them is our own (`relay.footgun.games`,
  `~/test_qwen/trystero_relay`); the others stay, because it is one server. Empty falls back to Trystero's
  list. To check the list, run word-fight's `npm run probe-relays` (it probes any relay, not only its own).
- **A room password.** `room_password` is passed to `joinRoom`, so a relay operator cannot rebuild the
  handshake key from the app id and room code alone. It ships in the page, so it is not a secret. Changing
  it splits players on the old page from those on the new one, as a protocol bump does.
- **Passive host.** The host joins its room passively: it listens and announces nothing until the guest
  announces, and falls quiet again after the guest leaves. A host waiting in the lobby sends the
  volunteer relays nothing instead of an announcement to each relay every minute. The guest announces.
- **Leave with the page.** On `pagehide` the open room is left, so the friend and the relays hear at once;
  a page restored from the back-forward cache reloads instead of resuming a closed room.
