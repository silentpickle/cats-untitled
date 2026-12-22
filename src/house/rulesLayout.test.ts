import { describe, expect, it } from "vitest";
import { MAIN_FLOOR } from "./mainFloor";
import { platformHeightAt, toWorld } from "./toWorld";

/** Finer than the narrowest perch, so moving any one of them shows. */
const PROBE_METRES = 0.1;
const CENTIMETRES = 2;

function steps(from: number, to: number): number[] {
  const count = Math.floor((to - from) / PROBE_METRES);
  return Array.from({ length: count + 1 }, (_, i) => from + i * PROBE_METRES);
}

/** One line per row of the house, each perch height in centimetres; "." is bare floor. */
function heightMap(): string[] {
  const { bounds } = MAIN_FLOOR;
  return steps(bounds.minZ, bounds.maxZ).map((z) =>
    steps(bounds.minX, bounds.maxX)
      .map((x) => platformHeightAt(MAIN_FLOOR, x, z))
      .map((height) => (height === 0 ? "." : height.toFixed(CENTIMETRES)))
      .join(" "),
  );
}

/**
 * Everything the game rules read from the house, held against a recorded copy. Restyling a room must leave
 * this alone; a change here is a change to how the game plays. Update it with `vitest -u` only on purpose.
 */
describe("main floor rules layout", () => {
  it("walls_blocks_and_spots_unchanged", async () => {
    const world = JSON.stringify(toWorld(MAIN_FLOOR), null, 1);
    await expect(`${world}\n`).toMatchFileSnapshot("__golden__/mainFloorWorld.json");
  });

  it("perch_heights_unchanged", async () => {
    await expect(`${heightMap().join("\n")}\n`).toMatchFileSnapshot(
      "__golden__/mainFloorHeights.txt",
    );
  });
});
