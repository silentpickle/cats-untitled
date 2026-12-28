import * as THREE from "three";
import type { NapPointPlacement } from "../house/types";
import type { CatId, GameState, NapPointState, TreatSpawnDef, Vec2 } from "../sim/types";
import { NO_CONTACT_SHADOW } from "./effects";
import { pawRingTexture } from "./pawRing";
import { loosePiece } from "./props";

const CAT_COLORS: Record<CatId, number> = { brother: 0xffa63d, sister: 0x5fd0ff };
const NEUTRAL = 0xffffff;

const RING = {
  inner: 0.48,
  outer: 0.6,
  segments: 40,
  lift: 0.03,
  opacity: 0.85,
  fillOpacity: 0.45,
  /** The filling disc sits this far under the ring, so the paw always shows on top. */
  fillGap: 0.004,
};
const TREAT = { prop: "fish_treat", scale: 1.25, height: 0.2, spin: 1.8, bob: 0.05, bobRate: 3 };
const HALF = 0.5;
const FLAT = -Math.PI * HALF;
const GOAL = {
  inner: 0.12,
  outer: 0.2,
  lift: 0.04,
  color: 0xffffff,
  opacity: 0.9,
  pulse: 0.2,
  rate: 6,
};
const MIN_FILL = 0.001;

/** A ring segment is two triangles. */
const INDICES_PER_SEGMENT = 6;

interface PointMarker {
  readonly ring: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  /** The owner's colour over the white ring, shrinking as the claim runs out. */
  readonly claim: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>;
  readonly fill: THREE.Mesh<THREE.CircleGeometry, THREE.MeshBasicMaterial>;
}

function ringMaterial(paws: THREE.Texture): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({
    map: paws,
    color: NEUTRAL,
    transparent: true,
    opacity: RING.opacity,
    depthWrite: false,
  });
}

function pointMarker(point: NapPointPlacement, paws: THREE.Texture): PointMarker {
  const ring = new THREE.Mesh(
    new THREE.PlaneGeometry(RING.outer + RING.outer, RING.outer + RING.outer),
    ringMaterial(paws),
  );
  // Cut from the same picture as the ring, so the two line up exactly.
  const claim = new THREE.Mesh(
    new THREE.RingGeometry(RING.inner, RING.outer, RING.segments),
    ringMaterial(paws),
  );
  claim.renderOrder = 1;
  claim.visible = false;
  const fill = new THREE.Mesh(
    new THREE.CircleGeometry(RING.inner, RING.segments),
    new THREE.MeshBasicMaterial({ color: NEUTRAL, transparent: true, opacity: RING.fillOpacity }),
  );
  for (const mesh of [ring, claim, fill]) {
    mesh.rotation.x = FLAT;
    mesh.userData[NO_CONTACT_SHADOW] = true;
    mesh.position.set(point.pos.x, point.height + RING.lift, point.pos.z);
  }
  fill.position.y -= RING.fillGap;
  fill.visible = false;
  return { ring, claim, fill };
}

/** Draws as much of the owner's ring as there is claim left. */
function showClaim(claim: PointMarker["claim"], point: NapPointState, claimSeconds: number): void {
  claim.visible = point.owner !== null;
  if (point.owner === null) return;
  const segments = Math.ceil((RING.segments * point.claimLeft) / claimSeconds);
  claim.geometry.setDrawRange(0, segments * INDICES_PER_SEGMENT);
  claim.material.color.setHex(CAT_COLORS[point.owner]);
}

/** Rings on the nap points and the treats lying about. */
export class Markers {
  readonly object = new THREE.Group();
  private readonly points = new Map<string, PointMarker>();
  private readonly treats = new Map<string, THREE.Object3D>();
  private clock = 0;
  private readonly goal = new THREE.Mesh(
    new THREE.RingGeometry(GOAL.inner, GOAL.outer, RING.segments),
    new THREE.MeshBasicMaterial({ color: GOAL.color, transparent: true, opacity: GOAL.opacity }),
  );

  private constructor(
    napPoints: readonly NapPointPlacement[],
    treatSpawns: readonly TreatSpawnDef[],
    private readonly claimSeconds: number,
    biscuit: THREE.Object3D,
  ) {
    const paws = pawRingTexture();
    for (const point of napPoints) {
      const marker = pointMarker(point, paws);
      this.points.set(point.id, marker);
      this.object.add(marker.ring, marker.claim, marker.fill);
    }
    this.goal.rotation.x = FLAT;
    this.goal.visible = false;
    this.object.add(this.goal);
    for (const spawn of treatSpawns) {
      const treat = biscuit.clone();
      treat.scale.setScalar(TREAT.scale);
      treat.position.set(spawn.pos.x, TREAT.height, spawn.pos.z);
      this.treats.set(spawn.id, treat);
      this.object.add(treat);
    }
  }

  static async load(
    napPoints: readonly NapPointPlacement[],
    treatSpawns: readonly TreatSpawnDef[],
    claimSeconds: number,
  ): Promise<Markers> {
    return new Markers(napPoints, treatSpawns, claimSeconds, await loosePiece(TREAT.prop));
  }

  /** Shows where the player tapped, at the height of whatever is there; null hides it. */
  setGoal(pos: Vec2 | null, height: number): void {
    this.goal.visible = pos !== null;
    if (pos !== null) {
      this.goal.position.set(pos.x, height + GOAL.lift, pos.z);
    }
  }

  update(state: GameState, dt: number): void {
    this.clock += dt;
    this.goal.scale.setScalar(1 + Math.sin(this.clock * GOAL.rate) * GOAL.pulse);
    for (const point of state.points) {
      const marker = this.points.get(point.id);
      if (marker === undefined) {
        continue;
      }
      showClaim(marker.claim, point, this.claimSeconds);
      marker.fill.visible = point.capturer !== null && point.progress > MIN_FILL;
      if (point.capturer !== null) {
        marker.fill.material.color.setHex(CAT_COLORS[point.capturer]);
        marker.fill.scale.setScalar(Math.max(point.progress, MIN_FILL));
      }
    }
    for (const treatState of state.treats) {
      const treat = this.treats.get(treatState.id);
      if (treat === undefined) {
        continue;
      }
      treat.visible = treatState.available;
      treat.rotation.y = this.clock * TREAT.spin;
      treat.position.y = TREAT.height + Math.sin(this.clock * TREAT.bobRate) * TREAT.bob;
    }
  }
}
