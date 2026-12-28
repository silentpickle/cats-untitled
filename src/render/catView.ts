import * as THREE from "three";
import { easeShare, headingVector } from "../sim/geometry";
import type { CatId, CatSettings, CatState } from "../sim/types";
import { ACTS, PLAYED_ONCE, POSES, clipFor, restingPose, type Clip, type Pose } from "./catClips";
import { Fur, type FurLook } from "./fur";
import { NO_CONTACT_SHADOW } from "./effects";
import { Leap } from "./leap";
import { loadGltf } from "./models";

interface CatLook {
  readonly model: string;
  /** Metres to the ear tips, before the cat's own scale. Larger than life, to read from up there. */
  readonly height: number;
  readonly fur: FurLook;
}

const LOOKS: Record<CatId, CatLook> = {
  brother: {
    model: "aragorn.glb",
    height: 0.54,
    fur: { length: 0.011, density: 1100, root: 0x050405, tip: 0x3c3635 },
  },
  sister: {
    model: "arwen.glb",
    height: 0.6,
    fur: { length: 0.008, density: 1250, root: 0x050405, tip: 0x3c3635 },
  },
};

/** The body mesh's material name in both models: the part that grows fur. */
const FUR_MATERIAL = "fur";

const TUNING = {
  fade: 0.16,
  leapFade: 0.07,
  turnSpeed: 14,
  /** Floor height is read this far ahead of the cat, and further at full tilt, to time a leap. */
  lookAhead: 0.22,
  lookAheadZoom: 0.3,
  swaggerRoll: 0.035,
  swaggerRate: 7,
  runPace: 1.15,
  /** Legs go this much faster again at full tilt. */
  zoomPace: 0.7,
  /** The brother breaks from a walk into a run past this much zoom. */
  brotherRunZoom: 0.25,
  swatPace: 1.1,
  lungeSeconds: 0.28,
  lungeReach: 0.45,
  ownGhost: 0.38,
  rivalGhost: 0.1,
  ghostEase: 10,
  solid: 0.99,
} as const;

/** Squash and stretch: how the body gives with each leap, landing and sprint. */
const STRETCH = {
  leap: 0.06,
  zoom: 0.04,
  landing: 0.12,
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

/** The top of the skull between the ears, in the head bone's own frame. */
const CROWN = { x: 0, y: 0.014, z: -0.044 } as const;

const FULL_TURN = Math.PI + Math.PI;

/** Height of whatever a cat would stand on at a spot in the house. */
export type GroundAt = (x: number, z: number) => number;

/** Where a cat stands in a scene: on the floor or on something, and which way it faces. */
export interface Stand {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly facing: number;
}

type Actions = Record<Pose, THREE.AnimationAction> & Partial<Record<Clip, THREE.AnimationAction>>;

/** Every material on the cat, each its own copy so one cat can fade without the other. */
function ownMaterials(model: THREE.Object3D): THREE.MeshStandardMaterial[] {
  const copies = new Map<THREE.Material, THREE.MeshStandardMaterial>();
  model.traverse((child) => {
    if (!(child instanceof THREE.Mesh)) {
      return;
    }
    const original = child.material as THREE.MeshStandardMaterial;
    const copy = copies.get(original) ?? original.clone();
    copy.vertexColors = false;
    copies.set(original, copy);
    child.material = copy;
    child.castShadow = true;
    child.frustumCulled = false;
  });
  return [...copies.values()];
}

function furryBody(model: THREE.Object3D): THREE.SkinnedMesh {
  let body: THREE.SkinnedMesh | undefined;
  model.traverse((child) => {
    if (
      child instanceof THREE.SkinnedMesh &&
      (child.material as THREE.Material).name === FUR_MATERIAL
    ) {
      body = child as THREE.SkinnedMesh;
    }
  });
  if (body === undefined) {
    throw new Error("cat model has no fur");
  }
  return body;
}

function meshesOf(model: THREE.Object3D): THREE.Mesh[] {
  const meshes: THREE.Mesh[] = [];
  model.traverse((part) => {
    if (part instanceof THREE.Mesh) meshes.push(part as THREE.Mesh);
  });
  return meshes;
}

function holdAtEnd(action: THREE.AnimationAction): THREE.AnimationAction {
  action.setLoop(THREE.LoopOnce, 1);
  action.clampWhenFinished = true;
  return action;
}

function headBone(model: THREE.Object3D): THREE.Object3D {
  const head = model.getObjectByName("Head");
  if (head === undefined) {
    throw new Error("cat model has no head");
  }
  return head;
}

function gait(state: CatState, id: CatId, idleSeconds: number): Pose {
  if (!state.moving) {
    return restingPose(idleSeconds);
  }
  return id === "sister" || state.zoom > TUNING.brotherRunZoom ? "run" : "walk";
}

const NAP: Record<CatId, Pose> = { brother: "sprawl", sister: "loaf" };

function poseFor(state: CatState, id: CatId, airborne: boolean, idleSeconds: number): Pose {
  if (state.stunnedFor > 0) {
    return "startled";
  }
  if (airborne) {
    return "leap";
  }
  if (state.fleeFor > 0) {
    return "run";
  }
  return state.napping ? NAP[id] : gait(state, id, idleSeconds);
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
  /** Tips and stretches with a leap; `body` inside it rolls for a swagger. */
  private readonly spring = new THREE.Group();
  private readonly body = new THREE.Group();
  private readonly mixer: THREE.AnimationMixer;
  private readonly actions: Actions;
  private readonly leap = new Leap();
  private pose: Clip = "idle";
  private swatting = false;
  private walkClock = 0;
  private lungeLeft = 0;
  private landingLeft = 0;
  private stretch = 0;
  private bank = 0;
  private crouch = 1;
  private opacity = 1;
  private idleSeconds = 0;
  private readonly materials: THREE.MeshStandardMaterial[];
  /** The parts of the model that cast a shadow; the fur shells added later never do. */
  private readonly casters: readonly THREE.Mesh[];
  private readonly fur: Fur;
  private readonly head: THREE.Object3D;

  constructor(
    private readonly id: CatId,
    model: THREE.Object3D,
    clips: readonly THREE.AnimationClip[],
    settings: CatSettings,
  ) {
    this.materials = ownMaterials(model);
    this.casters = meshesOf(model);
    model.updateMatrixWorld(true);
    const size = new THREE.Box3().setFromObject(model).getSize(new THREE.Vector3());
    const look = LOOKS[id];
    this.body.scale.setScalar((look.height * settings.scale) / size.y);
    this.fur = new Fur(furryBody(model), look.fur);
    this.head = headBone(model);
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

  private buildActions(clips: readonly THREE.AnimationClip[]): Actions {
    const names: readonly Clip[] = [...POSES, ...ACTS[this.id]];
    const entries = names.map((name) => {
      const action = this.mixer.clipAction(clipFor(clips, name));
      return [name, PLAYED_ONCE.has(name) ? holdAtEnd(action) : action] as const;
    });
    const actions = Object.fromEntries(entries) as Actions;
    actions.swat.timeScale = TUNING.swatPace;
    return actions;
  }

  /** Layers of fur: more is softer and slower to draw. */
  setFurShells(count: number): void {
    this.fur.grow(count);
  }

  playSwat(): void {
    this.swatting = true;
    this.lungeLeft = TUNING.lungeSeconds;
    this.switchTo("swat");
  }

  private switchTo(pose: Clip): void {
    const next = this.actions[pose];
    if (pose === this.pose || next === undefined) {
      return;
    }
    const previous = this.actions[this.pose];
    const fade = pose === "leap" || this.pose === "leap" ? TUNING.leapFade : TUNING.fade;
    this.pose = pose;
    next.reset().fadeIn(fade).play();
    previous?.fadeOut(fade);
  }

  /** Swaps the cat's left and right, for a clip that was made leaning the other way. */
  set mirrored(on: boolean) {
    this.object.scale.x = on ? -1 : 1;
  }

  /** The top of its head, in the house, as it is posed now. */
  crown(out: THREE.Vector3): void {
    this.object.updateWorldMatrix(true, true);
    this.head.localToWorld(out.copy(CROWN));
  }

  /** Acts in a victory scene in place of following the game. */
  perform(clip: Clip, at: Stand, dt: number): void {
    this.swatting = false;
    this.switchTo(clip);
    this.actions.run.timeScale = TUNING.runPace;
    this.mixer.update(dt);
    this.object.position.set(at.x, at.y, at.z);
    this.object.rotation.y = at.facing;
    this.spring.position.set(0, 0, 0);
    this.spring.rotation.set(0, 0, 0);
    this.spring.scale.setScalar(1);
    this.body.rotation.z = 0;
    this.fade(false, true, dt);
    this.castShadow(true);
  }

  /** `ownView` is true when the player is this cat's side of a stealth (she sees herself faintly). */
  update(state: CatState, groundAt: GroundAt, dt: number, ownView: boolean): void {
    this.hop(state, groundAt, dt);
    this.idleSeconds = state.moving || state.napping ? 0 : this.idleSeconds + dt;
    if (!this.swatting) {
      this.switchTo(poseFor(state, this.id, this.leap.airborne, this.idleSeconds));
    }
    this.actions.run.timeScale = TUNING.runPace + state.zoom * TUNING.zoomPace;
    this.mixer.update(dt);

    this.object.position.set(state.pos.x, this.leap.height, state.pos.z);
    const turn = shortestTurn(this.object.rotation.y, state.facing);
    this.object.rotation.y += turn * easeShare(TUNING.turnSpeed, dt);

    this.springiness(state, turn, dt);
    this.swagger(state, dt);
    this.lunge(dt);
    const vanished = state.stealthFor > 0;
    this.fade(vanished, ownView, dt);
    this.castShadow(ownView || !vanished);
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
    this.stretch += (goal - this.stretch) * easeShare(STRETCH.ease, dt);
    this.crouch +=
      ((state.hidden ? STRETCH.crouch : 1) - this.crouch) * easeShare(STRETCH.crouchEase, dt);
    const across = 1 - this.stretch * STRETCH.thin;
    const tall = this.stretch < 0 ? 1 + this.stretch : across;
    this.spring.scale.set(across, tall * this.crouch, 1 + this.stretch);

    const pitch = -this.leap.rise * STRETCH.pitch;
    this.spring.rotation.x += (pitch - this.spring.rotation.x) * easeShare(STRETCH.ease, dt);

    const lean = THREE.MathUtils.clamp(-turn * STRETCH.bank, -STRETCH.maxBank, STRETCH.maxBank);
    this.bank += (lean * state.zoom - this.bank) * easeShare(STRETCH.bankEase, dt);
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
    this.opacity += (goal - this.opacity) * easeShare(TUNING.ghostEase, dt);
    const seeThrough = this.opacity < TUNING.solid;
    this.fur.visible = !seeThrough;
    this.object.userData[NO_CONTACT_SHADOW] = seeThrough;
    for (const material of this.materials) {
      // Three.js only notices a change to `transparent` when the material is flagged for rebuild.
      material.needsUpdate = material.transparent !== seeThrough;
      material.transparent = seeThrough;
      material.opacity = seeThrough ? this.opacity : 1;
    }
  }

  /** A shadow ignores how see-through the cat is, so a hunted cat has to drop it to stay hidden. */
  private castShadow(on: boolean): void {
    for (const part of this.casters) part.castShadow = on;
  }

  /** The brother rolls his shoulders when he walks; it straightens out as he gets up to speed. */
  private swagger(state: CatState, dt: number): void {
    if (this.id !== "brother") {
      return;
    }
    this.walkClock += dt;
    const roll = state.moving ? Math.sin(this.walkClock * TUNING.swaggerRate) : 0;
    this.body.rotation.z = roll * TUNING.swaggerRoll * (1 - state.zoom);
  }
}

async function loadCat(id: CatId, settings: CatSettings): Promise<CatView> {
  const gltf = await loadGltf(LOOKS[id].model);
  return new CatView(id, gltf.scene, gltf.animations, settings);
}

export async function loadCatViews(
  cats: Readonly<Record<CatId, CatSettings>>,
): Promise<Record<CatId, CatView>> {
  const [brother, sister] = await Promise.all([
    loadCat("brother", cats.brother),
    loadCat("sister", cats.sister),
  ]);
  return { brother, sister };
}
