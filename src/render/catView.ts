import * as THREE from "three";
import { clone as cloneSkinned } from "three/addons/utils/SkeletonUtils.js";
import { easeShare } from "../sim/geometry";
import type { CatId, CatSettings, CatState } from "../sim/types";
import { blackCatTexture } from "./catTexture";
import { loadGltf } from "./models";

const CAT_MODEL = "cat.glb";

/** Nose-to-tail length of the sister in metres, before each cat's own scale. Larger than life. */
const BASE_LENGTH = 0.8;
/** Turn that makes the model's nose point along +z. */
const MODEL_YAW = 0;

const TUNING = {
  fade: 0.18,
  turnSpeed: 10,
  climbSpeed: 9,
  loafSquash: 0.72,
  loafEase: 6,
  swaggerRoll: 0.09,
  swaggerRate: 5,
  brotherWidth: 1.34,
  sprawlRoll: 1.3,
  sprawlEase: 4,
  /** How far his side and his middle sit from his feet, as fractions of his length. */
  sprawlLift: 0.1,
  sprawlShift: 0.17,
  brotherWalkPace: 0.8,
  sisterRunPace: 1.2,
  napPace: 0.35,
  chestFleckSize: 0.07,
  chestFleckHeight: 0.2,
  chestFleckForward: 0.3,
  roughness: 0.85,
  lungeSeconds: 0.28,
  lungeReach: 0.45,
  ownGhost: 0.38,
  rivalGhost: 0.1,
  ghostEase: 10,
  solid: 0.99,
} as const;

const WHITE = 0xffffff;
const FULL_TURN = Math.PI + Math.PI;

type Pose = "idle" | "walk" | "run" | "nap" | "startled" | "swat";

const CLIP_SUFFIX: Record<Pose, string> = {
  idle: "Idle",
  walk: "Walk",
  run: "Run",
  nap: "Idle",
  startled: "Jump_Loop",
  swat: "Headbutt",
};

function clipFor(clips: readonly THREE.AnimationClip[], pose: Pose): THREE.AnimationClip {
  const suffix = `|${CLIP_SUFFIX[pose]}`;
  const clip = clips.find((candidate) => candidate.name.endsWith(suffix));
  if (clip === undefined) {
    throw new Error(`cat model has no ${CLIP_SUFFIX[pose]} animation`);
  }
  return clip;
}

function paintBlack(model: THREE.Object3D): THREE.MeshStandardMaterial[] {
  let painted: THREE.Texture | null = null;
  const materials: THREE.MeshStandardMaterial[] = [];
  model.traverse((child) => {
    if (!(child instanceof THREE.Mesh)) {
      return;
    }
    const original = child.material as THREE.MeshStandardMaterial;
    if (original.map === null) {
      return;
    }
    painted ??= blackCatTexture(original.map);
    const black = new THREE.MeshStandardMaterial({ map: painted, roughness: TUNING.roughness });
    materials.push(black);
    child.material = black;
    child.castShadow = true;
    child.frustumCulled = false;
  });
  return materials;
}

function poseFor(state: CatState, id: CatId): Pose {
  if (state.stunnedFor > 0) {
    return "startled";
  }
  if (state.fleeFor > 0) {
    return "run";
  }
  if (state.napping) {
    return "nap";
  }
  if (!state.moving) {
    return "idle";
  }
  return id === "sister" ? "run" : "walk";
}

function shortestTurn(from: number, to: number): number {
  const diff = (to - from) % FULL_TURN;
  if (diff > Math.PI) {
    return diff - FULL_TURN;
  }
  if (diff < -Math.PI) {
    return diff + FULL_TURN;
  }
  return diff;
}

/** One cat on screen: the model, its animations, and how it follows the game state. */
export class CatView {
  readonly object = new THREE.Group();
  private readonly body = new THREE.Group();
  private readonly mixer: THREE.AnimationMixer;
  private readonly actions: Record<Pose, THREE.AnimationAction>;
  private pose: Pose = "idle";
  private swatting = false;
  private walkClock = 0;
  private lungeLeft = 0;
  private opacity = 1;
  private readonly materials: THREE.MeshStandardMaterial[];
  private readonly baseScale: THREE.Vector3;
  private readonly model: THREE.Object3D;
  /** The sister's white patch and its height while she stands. */
  private readonly fleck: { readonly mesh: THREE.Mesh; readonly standing: number } | null = null;
  private readonly halfWidth: number;
  private readonly halfHeight: number;

  constructor(
    private readonly id: CatId,
    model: THREE.Object3D,
    clips: readonly THREE.AnimationClip[],
    settings: CatSettings,
  ) {
    this.model = model;
    this.materials = paintBlack(model);
    model.rotation.y = MODEL_YAW;
    model.updateMatrixWorld(true);
    const size = new THREE.Box3().setFromObject(model).getSize(new THREE.Vector3());
    const unit = (BASE_LENGTH * settings.scale) / Math.max(size.x, size.z);
    const width = id === "brother" ? TUNING.brotherWidth : 1;
    this.baseScale = new THREE.Vector3(unit * width, unit, unit);
    const length = BASE_LENGTH * settings.scale;
    this.halfWidth = length * TUNING.sprawlLift * width;
    this.halfHeight = length * TUNING.sprawlShift;
    this.body.scale.copy(this.baseScale);
    this.body.add(model);
    this.object.add(this.body);
    if (id === "sister") {
      const fleck = this.chestFleck(settings.scale);
      this.materials.push(fleck.material);
      this.object.add(fleck);
      this.fleck = { mesh: fleck, standing: fleck.position.y };
    }

    this.mixer = new THREE.AnimationMixer(model);
    this.actions = this.buildActions(clips);
    this.actions.idle.play();
    this.mixer.addEventListener("finished", () => {
      this.swatting = false;
    });
  }

  private buildActions(clips: readonly THREE.AnimationClip[]): Record<Pose, THREE.AnimationAction> {
    const action = (pose: Pose): THREE.AnimationAction =>
      this.mixer.clipAction(clipFor(clips, pose));
    const actions = {
      idle: action("idle"),
      walk: action("walk"),
      run: action("run"),
      nap: action("nap"),
      startled: action("startled"),
      swat: action("swat"),
    };
    actions.swat.setLoop(THREE.LoopOnce, 1);
    // Hold the last frame while the next pose fades in, or the resting pose shows through.
    actions.swat.clampWhenFinished = true;
    actions.walk.timeScale = this.id === "brother" ? TUNING.brotherWalkPace : 1;
    actions.run.timeScale = this.id === "sister" ? TUNING.sisterRunPace : 1;
    return actions;
  }

  /** The sister's tiny white patch. */
  private chestFleck(scale: number): THREE.Mesh<THREE.BoxGeometry, THREE.MeshStandardMaterial> {
    const edge = TUNING.chestFleckSize * scale;
    const fleck = new THREE.Mesh(
      new THREE.BoxGeometry(edge, edge, edge),
      new THREE.MeshStandardMaterial({ color: WHITE }),
    );
    const reach = BASE_LENGTH * scale;
    fleck.position.set(0, reach * TUNING.chestFleckHeight, reach * TUNING.chestFleckForward);
    return fleck;
  }

  playSwat(): void {
    this.swatting = true;
    this.lungeLeft = TUNING.lungeSeconds;
    this.switchTo("swat");
  }

  private switchTo(pose: Pose): void {
    if (pose === this.pose) {
      return;
    }
    const next = this.actions[pose];
    const previous = this.actions[this.pose];
    this.pose = pose;
    if (next === previous) {
      return;
    }
    next.reset().fadeIn(TUNING.fade).play();
    previous.fadeOut(TUNING.fade);
  }

  /** `ownView` is true when the player is this cat's side of a stealth (she sees herself faintly). */
  update(state: CatState, groundHeight: number, dt: number, ownView: boolean): void {
    if (!this.swatting) {
      this.switchTo(poseFor(state, this.id));
    }
    const napping = this.pose === "nap";
    this.mixer.timeScale = napping ? TUNING.napPace : 1;
    this.mixer.update(dt);

    this.object.position.x = state.pos.x;
    this.object.position.z = state.pos.z;
    this.object.position.y +=
      (groundHeight - this.object.position.y) * easeShare(TUNING.climbSpeed, dt);
    const turn = shortestTurn(this.object.rotation.y, state.facing);
    this.object.rotation.y += turn * easeShare(TUNING.turnSpeed, dt);

    this.settle(napping, dt);
    this.roll(state.moving, napping, dt);
    this.lunge(dt);
    const vanished = state.stealthFor > 0;
    this.fade(vanished, ownView, dt);
    this.castShadow(ownView || !vanished);
  }

  /** A quick hop forward and back so a swat reads even when he is standing still. */
  private lunge(dt: number): void {
    this.lungeLeft = Math.max(0, this.lungeLeft - dt);
    const done = 1 - this.lungeLeft / TUNING.lungeSeconds;
    this.body.position.z = Math.sin(Math.PI * done) * TUNING.lungeReach;
  }

  /** Stealth: faint to the player who is hiding, nearly gone to the player who is hunting. */
  private fade(unseen: boolean, ownView: boolean, dt: number): void {
    const ghost = ownView ? TUNING.ownGhost : TUNING.rivalGhost;
    const goal = unseen ? ghost : 1;
    this.opacity += (goal - this.opacity) * easeShare(TUNING.ghostEase, dt);
    const seeThrough = this.opacity < TUNING.solid;
    for (const material of this.materials) {
      // Three.js only notices a change to `transparent` when the material is flagged for rebuild.
      material.needsUpdate = material.transparent !== seeThrough;
      material.transparent = seeThrough;
      material.opacity = seeThrough ? this.opacity : 1;
    }
  }

  /** A shadow ignores how see-through the cat is, so a hunted cat has to drop it to stay hidden. */
  private castShadow(on: boolean): void {
    this.model.traverse((part) => {
      if (part instanceof THREE.Mesh) part.castShadow = on;
    });
  }

  /** The sister sinks into a loaf while napping; her brother flops on his side instead. */
  private settle(napping: boolean, dt: number): void {
    const loafing = napping && this.id === "sister";
    const goal = this.baseScale.y * (loafing ? TUNING.loafSquash : 1);
    this.body.scale.y += (goal - this.body.scale.y) * easeShare(TUNING.loafEase, dt);
    if (this.fleck === null) return;
    const squash = this.body.scale.y / this.baseScale.y;
    this.fleck.mesh.position.y = this.fleck.standing * squash;
  }

  /** The brother rolls his shoulders when he walks and sprawls on his side when he naps. */
  private roll(moving: boolean, napping: boolean, dt: number): void {
    if (this.id !== "brother") {
      return;
    }
    const lean = moving ? this.swagger(dt) : this.rest(napping, dt);
    this.body.rotation.z = lean;
    // Rolling about the feet would sink him into the floor and slide him off his spot.
    this.body.position.y = Math.abs(Math.sin(lean)) * this.halfWidth;
    this.body.position.x = Math.sin(lean) * this.halfHeight;
  }

  private swagger(dt: number): number {
    this.walkClock += dt;
    return Math.sin(this.walkClock * TUNING.swaggerRate) * TUNING.swaggerRoll;
  }

  private rest(napping: boolean, dt: number): number {
    const goal = napping ? TUNING.sprawlRoll : 0;
    const now = this.body.rotation.z;
    return now + (goal - now) * easeShare(TUNING.sprawlEase, dt);
  }
}

export async function loadCatViews(
  cats: Readonly<Record<CatId, CatSettings>>,
): Promise<Record<CatId, CatView>> {
  const gltf = await loadGltf(CAT_MODEL);
  const make = (id: CatId): CatView =>
    new CatView(id, cloneSkinned(gltf.scene), gltf.animations, cats[id]);
  return { brother: make("brother"), sister: make("sister") };
}
