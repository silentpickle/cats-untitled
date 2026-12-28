import { describe, expect, it } from "vitest";
import { Route } from "./route";

const HALF = 0.5;
const DIGITS = 3;
const LENGTH = 4;
const SOUTH = 0;
const EAST = Math.PI * HALF;

describe("a cat's route through a scene", () => {
  const south = new Route([
    { x: 1, z: 0 },
    { x: 1, z: LENGTH },
  ]);

  it("covers the metres asked for, facing the way it goes", () => {
    const at = south.at(1);
    expect(at.z).toBeCloseTo(1, DIGITS);
    expect(at.x).toBeCloseTo(1, DIGITS);
    expect(at.facing).toBeCloseTo(SOUTH, DIGITS);
  });

  it("stops at the end", () => {
    expect(south.at(LENGTH + 1).z).toBeCloseTo(LENGTH, DIGITS);
  });

  it("faces east when heading east", () => {
    const east = new Route([
      { x: 0, z: 0 },
      { x: LENGTH, z: 0 },
    ]);
    expect(east.at(1).facing).toBeCloseTo(EAST, DIGITS);
  });
});
