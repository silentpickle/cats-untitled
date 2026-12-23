import { describe, expect, it } from "vitest";
import { FrameWatch } from "./quality";

const SETTINGS = { minFps: 40, watchSeconds: 2 };
const FULL_FPS = 60;
const CHOPPY_FPS = 20;
const SMOOTH = 1 / FULL_FPS;
const CHOPPY = 1 / CHOPPY_FPS;
const LONG_RUN_SECONDS = 10;
const WARM_UP_SECONDS = 2.5;

function everSlow(dt: number, seconds: number): boolean {
  const watch = new FrameWatch(SETTINGS);
  return Array.from({ length: Math.round(seconds / dt) }, () => watch.tooSlow(dt)).includes(true);
}

describe("frame watch", () => {
  it("smooth_play_keeps_quality", () => {
    expect(everSlow(SMOOTH, LONG_RUN_SECONDS)).toBe(false);
  });

  it("choppy_play_is_noticed", () => {
    expect(everSlow(CHOPPY, LONG_RUN_SECONDS)).toBe(true);
  });

  it("slow_loading_does_not_count", () => {
    expect(everSlow(CHOPPY, WARM_UP_SECONDS)).toBe(false);
  });
});
