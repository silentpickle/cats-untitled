import { describe, expect, it } from "vitest";
import { restingPose } from "./catClips";

const JUST_STOPPED = 0.1;
const SITTING = 4;
const WASHING = 11;
const SITTING_AGAIN = 17;

describe("resting cat", () => {
  it.each([
    ["stands_at_first", JUST_STOPPED, "idle"],
    ["sits_after_a_while", SITTING, "sit"],
    ["washes_when_bored", WASHING, "groom"],
    ["sits_again_after_washing", SITTING_AGAIN, "sit"],
  ])("%s", (_name, seconds, pose) => {
    expect(restingPose(seconds)).toBe(pose);
  });
});
