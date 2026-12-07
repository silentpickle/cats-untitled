import type { NapPointPlacement } from "../house/types";
import type { Vec2 } from "../sim/types";

/** A tap this close to a nap ring's centre counts as a tap on the ring. */
export const RING_SNAP_METRES = 0.75;

/** Where a tap's line of sight crosses a horizontal plane at `height`, or null if it never does. */
export type GroundAt = (height: number) => Vec2 | null;

function distanceBetween(a: Vec2, b: Vec2): number {
  return Math.hypot(a.x - b.x, a.z - b.z);
}

function tappedRing(groundAt: GroundAt, points: readonly NapPointPlacement[]): Vec2 | null {
  for (const point of points) {
    const hit = groundAt(point.height);
    if (hit !== null && distanceBetween(hit, point.pos) <= RING_SNAP_METRES) {
      return point.pos;
    }
  }
  return null;
}

/**
 * Picks a nap ring's centre or a floor position. See `docs/DESIGN.md#tap-to-move`.
 */
export function pickGoal(groundAt: GroundAt, points: readonly NapPointPlacement[]): Vec2 | null {
  return tappedRing(groundAt, points) ?? groundAt(0);
}
