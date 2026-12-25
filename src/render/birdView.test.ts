import { describe, expect, it } from "vitest";
import { MAIN_FLOOR } from "../house/mainFloor";
import { SIM_STEP } from "../play/localMatch";
import { NO_BIRD } from "../sim/bird";
import type { BirdState } from "../sim/types";
import { BirdView } from "./birdView";

const FRAME = SIM_STEP;
const INSIDE: BirdState = { ...NO_BIRD, phase: "in" };
const LEAVING: BirdState = { ...NO_BIRD, phase: "leaving" };

/** Whether the bird is still drawn on the frame after it has gone. */
function drawnAfter(phases: readonly BirdState[]): boolean {
  const view = new BirdView(MAIN_FLOOR.bird);
  for (const bird of phases) view.update(bird, FRAME);
  view.update(NO_BIRD, FRAME);
  return view.object.visible;
}

describe("BirdView", () => {
  it("bird_climbs_away_after_it_leaves_by_the_door", () => {
    expect(drawnAfter([INSIDE, LEAVING])).toBe(true);
  });

  it("bird_is_gone_at_once_when_the_round_is_dropped", () => {
    expect(drawnAfter([INSIDE])).toBe(false);
  });
});
