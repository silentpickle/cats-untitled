import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { loadSettings } from "../config";
import { MAIN_FLOOR } from "../house/mainFloor";
import { toWorld } from "../house/toWorld";
import { SIM_STEP } from "../play/localMatch";
import { createGame } from "../sim";
import type { CatId, CatState } from "../sim/types";
import { ACTS, POSES } from "./catClips";
import { CatView } from "./catView";

const { sim } = loadSettings();
const { cats } = createGame(toWorld(MAIN_FLOOR), sim);
const FRAME = SIM_STEP;
const TWO_SECONDS_OF_FRAMES = 120;
/** Every clip holds the paw here; the model at rest has it at zero. */
const PAW_LIFT = 1;
const CLIP_SECONDS = 0.5;
const PRECISION_DIGITS = 4;

const FUR_SHELLS = 3;
const BONES_PER_CORNER = 4;
const FLOW_ATTRIBUTE = "_flow";

/** The least a cat model needs: a furry skinned body, a head bone and a paw to watch. */
function model() {
  const geometry = new THREE.BoxGeometry();
  geometry.setAttribute("color", geometry.getAttribute("position").clone());
  geometry.setAttribute(FLOW_ATTRIBUTE, geometry.getAttribute("position").clone());
  const corners = geometry.getAttribute("position").count;
  const bones = new Uint16Array(corners * BONES_PER_CORNER);
  const weights = new Float32Array(corners * BONES_PER_CORNER).map((_, i) =>
    i % BONES_PER_CORNER === 0 ? 1 : 0,
  );
  geometry.setAttribute("skinIndex", new THREE.BufferAttribute(bones, BONES_PER_CORNER));
  geometry.setAttribute("skinWeight", new THREE.BufferAttribute(weights, BONES_PER_CORNER));
  const coat = new THREE.SkinnedMesh(geometry, new THREE.MeshStandardMaterial({ name: "fur" }));
  const head = new THREE.Bone();
  head.name = "Head";
  coat.bind(new THREE.Skeleton([head]));
  const paw = new THREE.Object3D();
  paw.name = "paw";
  const root = new THREE.Group();
  root.add(head, coat, paw);
  return { root, coat, paw };
}

const CLIPS = [...POSES, ...ACTS.brother, ...ACTS.sister].map(
  (name) =>
    new THREE.AnimationClip(name, CLIP_SECONDS, [
      new THREE.NumberKeyframeTrack("paw.position[y]", [0, CLIP_SECONDS], [PAW_LIFT, PAW_LIFT]),
    ]),
);

function setup(id: CatId) {
  const parts = model();
  const view = new CatView(id, parts.root, CLIPS, sim.cats[id]);
  const draw = (patch: Partial<CatState>, frames: number, ownView = false): void => {
    for (let i = 0; i < frames; i += 1)
      view.update({ ...cats[id], ...patch }, () => 0, FRAME, ownView);
  };
  return { ...parts, view, draw };
}

describe("CatView", () => {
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

  it("fur_shells_never_cast_a_shadow", () => {
    const { root, coat, view, draw } = setup("sister");
    view.setFurShells(FUR_SHELLS);
    draw({}, 1);
    const casters: THREE.Object3D[] = [];
    root.traverse((part) => {
      if (part.castShadow) casters.push(part);
    });
    expect(casters).toEqual([coat]);
  });

  it("vanished_winner_gets_her_shadow_back_for_the_victory_scene", () => {
    const { coat, view, draw } = setup("sister");
    draw({ stealthFor: 1 }, 1);
    view.perform("peek", { x: 0, y: 0, z: 0, facing: 0 }, FRAME);
    expect(coat.castShadow).toBe(true);
  });
});
