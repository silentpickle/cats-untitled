import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { SceneCamera, blend, fieldOfView, type Shot } from "./shot";

const PHONE = 0.46;
const LAPTOP = 1.6;
const GAME_FOV = 38;
const HALF = 0.5;
const HALF_TURN_DEGREES = 180;
const DIGITS = 5;

const SHOT: Shot = {
  eye: { x: 0, y: 1, z: 4 },
  look: { x: 0, y: 1, z: 0 },
  width: 1.4,
  height: 1,
  near: 2.5,
};
const RANGE = SHOT.eye.z;

/** Metres across the picture at the thing looked at. */
function widthSeen(aspect: number): number {
  const half = (fieldOfView(SHOT, aspect) * HALF * Math.PI) / HALF_TURN_DEGREES;
  return (Math.tan(half) * RANGE * aspect) / HALF;
}

describe("framing a scene", () => {
  it("fits the full width on a tall phone", () => {
    expect(widthSeen(PHONE)).toBeCloseTo(SHOT.width, DIGITS);
  });

  it("fits the height, so more than the width, on a laptop", () => {
    expect(widthSeen(LAPTOP)).toBeGreaterThan(SHOT.width);
  });

  it("pushes in part way between two shots", () => {
    const close = { ...SHOT, width: 1, eye: { ...SHOT.eye, z: 2 } };
    const middle = blend(SHOT, close, HALF);
    expect(middle.eye.z).toBeCloseTo((SHOT.eye.z + close.eye.z) * HALF, DIGITS);
    expect(middle.width).toBeCloseTo((SHOT.width + close.width) * HALF, DIGITS);
  });
});

describe("borrowing the game's camera", () => {
  it("gives it back with its own lens", () => {
    const camera = new THREE.PerspectiveCamera(GAME_FOV, LAPTOP, 1);
    const before = camera.projectionMatrix.toArray();
    const borrowed = new SceneCamera(camera);
    borrowed.frame(SHOT);
    expect(camera.projectionMatrix.toArray()).not.toEqual(before);
    borrowed.giveBack();
    expect(camera.projectionMatrix.toArray()).toEqual(before);
    expect(camera.near).toBe(1);
  });
});
