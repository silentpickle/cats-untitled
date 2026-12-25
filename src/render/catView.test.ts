import * as THREE from "three";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { loadSettings } from "../config";
import { MAIN_FLOOR } from "../house/mainFloor";
import { toWorld } from "../house/toWorld";
import { SIM_STEP } from "../play/localMatch";
import { createGame } from "../sim";
import type { CatId, CatState } from "../sim/types";
import { CatView } from "./catView";

const { sim } = loadSettings();
const { cats } = createGame(toWorld(MAIN_FLOOR), sim);
const FRAME = SIM_STEP;
const TWO_SECONDS_OF_FRAMES = 120;
const POSES = ["Idle", "Walk", "Run", "Jump_Loop", "Headbutt"];
/** Every clip holds the paw here; the model at rest has it at zero. */
const PAW_LIFT = 1;
const CLIP_SECONDS = 0.5;
const PRECISION_DIGITS = 4;

function model() {
  const map = new THREE.Texture({ width: 1, height: 1 });
  const coat = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial({ map }));
  const paw = new THREE.Object3D();
  paw.name = "paw";
  const root = new THREE.Group();
  root.add(coat, paw);
  return { root, coat, paw };
}

const CLIPS = POSES.map(
  (pose) =>
    new THREE.AnimationClip(`Cat|${pose}`, CLIP_SECONDS, [
      new THREE.NumberKeyframeTrack("paw.position[y]", [0, CLIP_SECONDS], [PAW_LIFT, PAW_LIFT]),
    ]),
);

function setup(id: CatId) {
  const parts = model();
  const view = new CatView(id, parts.root, CLIPS, sim.cats[id]);
  const draw = (patch: Partial<CatState>, frames: number, ownView = false): void => {
    for (let i = 0; i < frames; i += 1) view.update({ ...cats[id], ...patch }, 0, FRAME, ownView);
  };
  return { ...parts, view, draw };
}

function chestFleck(view: CatView): THREE.Object3D {
  const fleck = view.object.children.find((child) => child instanceof THREE.Mesh);
  if (fleck === undefined) throw new Error("the sister has no chest fleck");
  return fleck;
}

describe("CatView", () => {
  beforeEach(() => {
    // No 2D canvas in Node, so the coat keeps its own texture.
    vi.stubGlobal("document", { createElement: () => ({ getContext: () => null }) });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("vanished_cat_casts_no_shadow_for_her_hunter", () => {
    const { coat, draw } = setup("sister");
    draw({}, 1);
    expect(coat.castShadow).toBe(true);
    draw({ stealthFor: 1 }, 1);
    expect(coat.castShadow).toBe(false);
    draw({}, 1);
    expect(coat.castShadow).toBe(true);
  });

  it("vanished_cat_keeps_her_shadow_in_her_own_view", () => {
    const { coat, draw } = setup("sister");
    draw({ stealthFor: 1 }, 1, true);
    expect(coat.castShadow).toBe(true);
  });

  it("swat_never_flashes_the_resting_pose", () => {
    const { paw, view, draw } = setup("brother");
    draw({}, 1);
    view.playSwat();
    const heights = Array.from({ length: TWO_SECONDS_OF_FRAMES }, () => {
      draw({}, 1);
      return paw.position.y;
    });
    expect(Math.min(...heights)).toBeCloseTo(PAW_LIFT, PRECISION_DIGITS);
  });

  it("chest_fleck_sinks_with_her_when_she_loafs", () => {
    const { view, draw } = setup("sister");
    draw({}, TWO_SECONDS_OF_FRAMES);
    const standing = chestFleck(view).position.y;
    draw({ napping: true }, TWO_SECONDS_OF_FRAMES);
    expect(chestFleck(view).position.y).toBeLessThan(standing);
  });
});
