import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { cornerColors } from "./props";

const CORNER_SIZE = 3;
const CORNERS = 2;
const HALF = 0.5;
const QUARTER = 0.25;

function twoCorners(): THREE.BufferGeometry {
  const corners = new Float32Array(CORNER_SIZE * CORNERS);
  return new THREE.BufferGeometry().setAttribute(
    "position",
    new THREE.BufferAttribute(corners, CORNER_SIZE),
  );
}

describe("colours on a furniture model's corners", () => {
  it("fills every corner with the material's colour when nothing is painted", () => {
    const colors = cornerColors(twoCorners(), new THREE.Color(1, HALF, 0));
    expect([...colors.array]).toEqual([1, HALF, 0, 1, HALF, 0]);
  });

  it("tints what the model has painted by the material's colour", () => {
    const painted = twoCorners().setAttribute(
      "color",
      new THREE.BufferAttribute(new Float32Array([1, 1, 1, 0, HALF, 1]), CORNER_SIZE),
    );
    const colors = cornerColors(painted, new THREE.Color(1, HALF, 1));
    expect([...colors.array]).toEqual([1, HALF, 1, 0, QUARTER, 1]);
  });
});
