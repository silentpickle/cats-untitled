import { describe, expect, it } from "vitest";
import { quietGame, withCat } from "../sim/testFixtures";
import type { CatId, GameState } from "../sim/types";
import { clipAt, progress, sceneFor, soundsBetween, type Beat, type Cue } from "./script";

const EVEN_SCORE = 40.9;
const ODD_SCORE = 41.2;

function finished(winner: CatId, score: number): GameState {
  return withCat(quietGame(), winner, { score });
}

describe("which scene the winner gets", () => {
  it.each([
    ["aragorn_even_score", "brother", EVEN_SCORE, "tuna"],
    ["aragorn_odd_score", "brother", ODD_SCORE, "sparrow"],
    ["arwen_even_score", "sister", EVEN_SCORE, "peek"],
    ["arwen_odd_score", "sister", ODD_SCORE, "bathroom"],
  ] as const)("%s", (_name, winner, score, scene) => {
    expect(sceneFor(finished(winner, score), winner)).toBe(scene);
  });
});

const TURN = 2;
const BEFORE_TURN = 1.99;
const BEATS: readonly [Beat, ...Beat[]] = [
  { at: 0, clip: "sit" },
  { at: TURN, clip: "claim" },
];

describe("clips in a scene", () => {
  it.each([
    ["first_clip_opens", 0, "sit"],
    ["first_clip_lasts", BEFORE_TURN, "sit"],
    ["next_clip_starts", TURN, "claim"],
  ])("%s", (_name, clock, clip) => {
    expect(clipAt(BEATS, clock)).toBe(clip);
  });
});

const NOT_STARTED = -1;
const CUES: readonly Cue[] = [
  { at: 0, sound: "treat" },
  { at: TURN, sound: "chirp" },
];

describe("sounds in a scene", () => {
  it("plays a cue at zero on the first frame", () => {
    expect(soundsBetween(CUES, NOT_STARTED, 0)).toEqual(["treat"]);
  });

  it("plays each cue once as the clock passes it", () => {
    expect(soundsBetween(CUES, 0, BEFORE_TURN)).toEqual([]);
    expect(soundsBetween(CUES, BEFORE_TURN, TURN)).toEqual(["chirp"]);
    expect(soundsBetween(CUES, TURN, TURN + 1)).toEqual([]);
  });
});

describe("progress", () => {
  const HALF = 0.5;
  const LONG_AFTER = 9;

  it("eases from 0 to 1 and stays there", () => {
    expect(progress(0, 1, TURN)).toBe(0);
    expect(progress(TURN, 1, TURN)).toBe(HALF);
    expect(progress(LONG_AFTER, 1, TURN)).toBe(1);
  });
});
