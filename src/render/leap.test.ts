import { describe, expect, it } from "vitest";
import { Leap, type LeapView } from "./leap";

/** One second of frames. */
const FRAMES = 60;
const DT = 1 / FRAMES;
const COUCH = 0.42;
const COUNTER = 0.95;
const DOORSTEP = 0.05;
const DIGITS = 2;

const FLOOR: LeapView = { ground: 0, ahead: 0, moving: true, zoom: 0 };

/** Heights over a second of the same surroundings. */
function heights(leap: Leap, view: LeapView): number[] {
  return Array.from({ length: FRAMES }, () => {
    leap.update(view, DT);
    return leap.height;
  });
}

/** A cat already standing on something. */
function standingOn(height: number): Leap {
  const leap = new Leap();
  const there = { ...FLOOR, ground: height, ahead: height, moving: false };
  heights(leap, there);
  return leap;
}

describe("Leap", () => {
  it("flat_walk_stays_down", () => {
    expect(Math.max(...heights(new Leap(), FLOOR))).toBe(0);
  });

  it("couch_ahead_leaps_up", () => {
    const leap = new Leap();
    const onCouch = { ...FLOOR, ground: COUCH, ahead: COUCH, moving: false };
    const track: number[] = [];
    for (let i = 0; i < FRAMES; i++) {
      leap.update(i === 0 ? { ...FLOOR, ahead: COUCH } : onCouch, DT);
      track.push(leap.height);
    }
    expect(Math.max(...track)).toBeGreaterThan(COUCH);
    expect(track.at(-1)).toBeCloseTo(COUCH, DIGITS);
    expect(leap.airborne).toBe(false);
  });

  it("still_cat_ignores_ahead", () => {
    const leap = new Leap();
    leap.update({ ...FLOOR, ahead: COUCH, moving: false }, DT);
    expect(leap.airborne).toBe(false);
  });

  it("counter_edge_leaps_down", () => {
    const leap = standingOn(COUNTER);
    leap.update({ ...FLOOR, ground: COUNTER }, DT);
    expect(leap.airborne).toBe(true);
    expect(heights(leap, { ...FLOOR, moving: false }).at(-1)).toBeCloseTo(0, DIGITS);
  });

  it("small_step_no_leap", () => {
    const leap = new Leap();
    const step = { ...FLOOR, ground: DOORSTEP, ahead: DOORSTEP };
    leap.update(step, DT);
    expect(leap.airborne).toBe(false);
    expect(heights(leap, step).at(-1)).toBeCloseTo(DOORSTEP, DIGITS);
  });

  it("full_tilt_bounds_along", () => {
    const track = heights(new Leap(), { ...FLOOR, zoom: 1 });
    const takeOffs = track.filter((h, i) => h > 0 && (track[i - 1] ?? 0) === 0);
    expect(takeOffs.length).toBeGreaterThan(1);
  });

  it("lands_exactly_once", () => {
    const leap = new Leap();
    const landings = Array.from({ length: FRAMES }, (_, i) =>
      leap.update(i === 0 ? { ...FLOOR, zoom: 1 } : FLOOR, DT),
    ).filter(Boolean);
    expect(landings).toHaveLength(1);
  });
});
