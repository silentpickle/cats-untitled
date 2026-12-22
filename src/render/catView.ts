import * as THREE from "three";
import { clone as cloneSkinned } from "three/addons/utils/SkeletonUtils.js";
import { headingVector } from "../sim/geometry";
import type { CatId, CatSettings, CatState } from "../sim/types";
import { clipFor, type Pose } from "./catClips";
import { blackCatTexture } from "./catTexture";
import { Leap } from "./leap";
import { loadGltf } from "./models";

const CAT_MODEL = "cat.glb";
/** The model carries a second, coarser mesh for phones; drawing both would double the cat. */
const SPARE_MESH = "cat_LOD1";

/** Height of the sister in metres, ears and all, before each cat's own scale. Larger than life. */
const BASE_HEIGHT = 0.72;

const TUNING = {
  fade: 0.16,
  leapFade: 0.07,
  turnSpeed: 14,
  /** Floor height is read this far ahead of the cat, and further at full tilt, to time a leap. */
  lookAhead: 0.22,
  lookAheadZoom: 0.3,
  brotherWidth: 1.16,
  swaggerRoll: 0.09,
  swaggerRate: 7,
  sprawlRoll: 1.3,
  sprawlEase: 4,
  /** How far his side and his middle sit from his feet, as fractions of his height. */
  sprawlLift: 0.26,
  sprawlShift: 0.34,
  brotherWalkPace: 1.1,
  runPace: 1.15,
  /** Legs go this much faster again at full tilt. */
  zoomPace: 0.7,
  /** The brother breaks from a walk into a run past this much zoom. */
  brotherRunZoom: 0.25,
  swatPace: 2.2,
  roughness: 0.62,
  lungeSeconds: 0.28,
  lungeReach: 0.45,
  ownGhost: 0.38,
  rivalGhost: 0.1,
  ghostEase: 10,
  solid: 0.99,
} as const;

/** Squash and stretch: how the body gives with each leap, landing and sprint. */
const STRETCH = {
  leap: 0.16,
  zoom: 0.08,
  landing: 0.26,
  /** Share of a stretch that comes off the height and width, so he keeps his bulk. */
  thin: 0.5,
  landingSeconds: 0.16,
  ease: 22,
  /** Height she flattens to while hidden, to fit under the low tables. */
  crouch: 0.54,
  crouchEase: 16,
  /** Radians the nose tips up at take-off and down at landing. */
  pitch: 0.42,
  /** Radians of lean per radian still to turn, at full tilt. */
  bank: 0.45,
  maxBank: 0.4,
  bankEase: 12,
} as const;

const FULL_TURN = Math.PI + Math.PI;

/** Height of whatever a cat would stand on at a spot in the house. */
export type GroundAt = (x: number, z: number) => number;

function paintBlack(model: THREE.Object3D, id: CatId): THREE.MeshStandardMaterial[] {
  const materials: THREE.MeshStandardMaterial[] = [];
  model.traverse((child) => {
    if (!(child instanceof THREE.Mesh)) {
      return;
    }
    const original = child.material as THREE.MeshStandardMaterial;
    if (original.map === null) {
      return;
    }
    const black = new THREE.MeshStandardMaterial({
      map: blackCatTexture(original.map, id === "sister"),
      roughness: TUNING.roughness,
      side: original.side,
    });
    materials.push(black);
    child.material = black;
    child.castShadow = true;
    child.frustumCulled = false;
  });
  return materials;
}

function gait(state: CatState, id: CatId): Pose {
  if (!state.moving) {
    return "idle";
  }
  return id === "sister" || state.zoom > TUNING.brotherRunZoom ? "run" : "walk";
}

const NAP: Record<CatId, Pose> = { brother: "sprawl", sister: "loaf" };

function poseFor(state: CatState, id: CatId, airborne: boolean): Pose {
  if (state.stunnedFor > 0) {
    return "startled";
  }
  if (airborne) {
    return "leap";
  }
  if (state.fleeFor > 0) {
    return "run";
  }
  return state.napping ? NAP[id] : gait(state, id);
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

function ease(rate: number, dt: number): number {
  return 1 - Math.exp(-rate * dt);
}

/** One cat on screen: the model, its animations, and how it follows the game state. */
export class CatView {
  readonly object = new THREE.Group();
  /** Tips and stretches with a leap; `body` inside it rolls for a swagger, a lean or a sprawl. */
  private readonly spring = new THREE.Group();
  private readonly body = new THREE.Group();
  private readonly mixer: THREE.AnimationMixer;
  private readonly actions: Record<Pose, THREE.AnimationAction>;
  private readonly leap = new Leap();
  private pose: Pose = "idle";
  private swatting = false;
  private walkClock = 0;
  private lungeLeft = 0;
  private landingLeft = 0;
  private stretch = 0;
  private bank = 0;
  private crouch = 1;
  private opacity = 1;
  private readonly materials: THREE.MeshStandardMaterial[];
  private readonly halfWidth: number;
  private readonly halfHeight: number;

  constructor(
    private readonly id: CatId,
    model: THREE.Object3D,
    clips: readonly THREE.AnimationClip[],
    settings: CatSettings,
  ) {
    model.getObjectByName(SPARE_MESH)?.removeFromParent();
    this.materials = paintBlack(model, id);
    model.updateMatrixWorld(true);
    const size = new THREE.Box3().setFromObject(model).getSize(new THREE.Vector3());
    const height = BASE_HEIGHT * settings.scale;
    const unit = height / size.y;
    const width = id === "brother" ? TUNING.brotherWidth : 1;
    this.halfWidth = height * TUNING.sprawlLift * width;
    this.halfHeight = height * TUNING.sprawlShift;
    this.body.scale.set(unit * width, unit, unit);
    this.body.add(model);
    this.spring.add(this.body);
    this.object.add(this.spring);

    this.mixer = new THREE.AnimationMixer(model);
    this.actions = this.buildActions(clips);
    this.actions.idle.play();
    this.mixer.addEventListener("finished", (event) => {
      this.swatting = this.swatting && event.action !== this.actions.swat;
    });
  }

  private buildActions(clips: readonly THREE.AnimationClip[]): Record<Pose, THREE.AnimationAction> {
    const action = (pose: Pose): THREE.AnimationAction =>
      this.mixer.clipAction(clipFor(clips, pose));
    const actions = {
      idle: action("idle"),
      walk: action("walk"),
      run: action("run"),
      sprawl: action("sprawl"),
      loaf: action("loaf"),
      startled: action("startled"),
      swat: action("swat"),
      leap: action("leap"),
    };
    for (const once of [actions.swat, actions.leap]) {
      once.setLoop(THREE.LoopOnce, 1);
      once.clampWhenFinished = true;
    }
    actions.swat.timeScale = TUNING.swatPace;
    actions.walk.timeScale = TUNING.brotherWalkPace;
    return actions;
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
    const fade = pose === "leap" || this.pose === "leap" ? TUNING.leapFade : TUNING.fade;
    this.pose = pose;
    next.reset().fadeIn(fade).play();
    previous.fadeOut(fade);
  }

  /** `ownView` is true when the player is this cat's side of a stealth (she sees herself faintly). */
  update(state: CatState, groundAt: GroundAt, dt: number, ownView: boolean): void {
    this.hop(state, groundAt, dt);
    if (!this.swatting) {
      this.switchTo(poseFor(state, this.id, this.leap.airborne));
    }
    this.actions.run.timeScale = TUNING.runPace + state.zoom * TUNING.zoomPace;
    this.mixer.update(dt);

    this.object.position.set(state.pos.x, this.leap.height, state.pos.z);
    const turn = shortestTurn(this.object.rotation.y, state.facing);
    this.object.rotation.y += turn * ease(TUNING.turnSpeed, dt);

    this.springiness(state, turn, dt);
    this.roll(state, dt);
    this.lunge(dt);
    this.fade(state.stealthFor > 0, ownView, dt);
  }

  /** Works out the height for this frame, starting a leap when the floor ahead steps up or down. */
  private hop(state: CatState, groundAt: GroundAt, dt: number): void {
    const reach = TUNING.lookAhead + TUNING.lookAheadZoom * state.zoom;
    const nose = headingVector(state.facing);
    const wasAirborne = this.leap.airborne;
    const landed = this.leap.update(
      {
        ground: groundAt(state.pos.x, state.pos.z),
        ahead: groundAt(state.pos.x + nose.x * reach, state.pos.z + nose.z * reach),
        moving: state.moving,
        zoom: state.hidden ? 0 : state.zoom,
      },
      dt,
    );
    if (landed) {
      this.landingLeft = STRETCH.landingSeconds;
    }
    if (this.leap.airborne && !wasAirborne) {
      const { leap } = this.actions;
      leap.timeScale = leap.getClip().duration / this.leap.seconds;
    }
  }

  /** Long and thin in the air and at a sprint, squashed on landing, leaning into turns. */
  private springiness(state: CatState, turn: number, dt: number): void {
    this.landingLeft = Math.max(0, this.landingLeft - dt);
    const flying = this.leap.airborne ? STRETCH.leap : state.zoom * STRETCH.zoom;
    const goal = this.landingLeft > 0 ? -STRETCH.landing : flying;
    this.stretch += (goal - this.stretch) * ease(STRETCH.ease, dt);
    this.crouch +=
      ((state.hidden ? STRETCH.crouch : 1) - this.crouch) * ease(STRETCH.crouchEase, dt);
    const across = 1 - this.stretch * STRETCH.thin;
    const tall = this.stretch < 0 ? 1 + this.stretch : across;
    this.spring.scale.set(across, tall * this.crouch, 1 + this.stretch);

    const pitch = -this.leap.rise * STRETCH.pitch;
    this.spring.rotation.x += (pitch - this.spring.rotation.x) * ease(STRETCH.ease, dt);

    const lean = THREE.MathUtils.clamp(-turn * STRETCH.bank, -STRETCH.maxBank, STRETCH.maxBank);
    this.bank += (lean * state.zoom - this.bank) * ease(STRETCH.bankEase, dt);
    this.spring.rotation.z = this.bank;
  }

  /** A quick hop forward and back so a swat reads even when he is standing still. */
  private lunge(dt: number): void {
    this.lungeLeft = Math.max(0, this.lungeLeft - dt);
    const done = 1 - this.lungeLeft / TUNING.lungeSeconds;
    this.spring.position.z = Math.sin(Math.PI * done) * TUNING.lungeReach;
  }

  /** Stealth: faint to the player who is hiding, nearly gone to the player who is hunting. */
  private fade(unseen: boolean, ownView: boolean, dt: number): void {
    const ghost = ownView ? TUNING.ownGhost : TUNING.rivalGhost;
    const goal = unseen ? ghost : 1;
    this.opacity += (goal - this.opacity) * ease(TUNING.ghostEase, dt);
    const seeThrough = this.opacity < TUNING.solid;
    for (const material of this.materials) {
      // Three.js only notices a change to `transparent` when the material is flagged for rebuild.
      material.needsUpdate = material.transparent !== seeThrough;
      material.transparent = seeThrough;
      material.opacity = seeThrough ? this.opacity : 1;
    }
  }

  /** The brother rolls his shoulders when he walks and sprawls on his side when he naps. */
  private roll(state: CatState, dt: number): void {
    if (this.id !== "brother") {
      return;
    }
    const lean = state.moving ? this.swagger(state.zoom, dt) : this.rest(state.napping, dt);
    this.body.rotation.z = lean;
    // Rolling about the feet would sink him into the floor and slide him off his spot.
    this.body.position.y = Math.abs(Math.sin(lean)) * this.halfWidth;
    this.body.position.x = Math.sin(lean) * this.halfHeight;
  }

  /** The swagger straightens out as he gets up to speed. */
  private swagger(zoom: number, dt: number): number {
    this.walkClock += dt;
    return Math.sin(this.walkClock * TUNING.swaggerRate) * TUNING.swaggerRoll * (1 - zoom);
  }

  private rest(napping: boolean, dt: number): number {
    const goal = napping ? TUNING.sprawlRoll : 0;
    const now = this.body.rotation.z;
    return now + (goal - now) * ease(TUNING.sprawlEase, dt);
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
