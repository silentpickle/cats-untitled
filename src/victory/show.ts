import * as THREE from "three";
import type { SoundName } from "../audio";
import type { CatView } from "../render/catView";
import type { Stage } from "../render/stage";
import { CAT_IDS, type CatId } from "../sim/types";
import { BathroomScene } from "./bathroomScene";
import { PeekScene } from "./peekScene";
import type { Scene } from "./scene";
import { SCENE_NAMES, soundsBetween, type SceneName } from "./script";
import { SceneCamera } from "./shot";
import { SparrowScene } from "./sparrowScene";
import { TunaScene } from "./tunaScene";

/** Seen past the edge of the lawn, which the game's own high camera never reaches. */
const SKY_COLOR = 0xb9d6ea;
const SKY = new THREE.Color(SKY_COLOR);
/** Before the first moment, so a cue at zero still sounds. */
const NOT_STARTED = -1;

export interface Moment {
  readonly sounds: readonly SoundName[];
  readonly purring: boolean;
}

/** Plays the winner's scene in the house, behind the result card. See docs/DESIGN.md#victory-scenes. */
export class VictoryShow {
  /** The scenes' props, out of sight until their scene plays. */
  readonly object = new THREE.Group();
  private scene: Scene | null = null;
  private clock = NOT_STARTED;
  private readonly camera: SceneCamera;
  private readonly indoors: THREE.Scene["background"];

  private constructor(
    private readonly scenes: Readonly<Record<SceneName, Scene>>,
    private readonly cats: Readonly<Record<CatId, CatView>>,
    private readonly stage: Pick<Stage, "scene" | "camera">,
    /** The rings, treats and bird of the round, which would clutter the picture. */
    private readonly clutter: readonly THREE.Object3D[],
  ) {
    this.camera = new SceneCamera(stage.camera);
    this.indoors = stage.scene.background;
    for (const name of SCENE_NAMES) {
      scenes[name].set.visible = false;
      this.object.add(scenes[name].set);
    }
  }

  static async load(
    cats: Readonly<Record<CatId, CatView>>,
    stage: Pick<Stage, "scene" | "camera">,
    clutter: readonly THREE.Object3D[],
  ): Promise<VictoryShow> {
    const [tuna, sparrow, bathroom] = await Promise.all([
      TunaScene.load(),
      SparrowScene.load(),
      BathroomScene.load(),
    ]);
    const scenes = { tuna, sparrow, bathroom, peek: new PeekScene() };
    return new VictoryShow(scenes, cats, stage, clutter);
  }

  get playing(): boolean {
    return this.scene !== null;
  }

  begin(name: SceneName): void {
    this.end();
    const scene = this.scenes[name];
    this.scene = scene;
    this.clock = NOT_STARTED;
    this.dress(scene, true);
  }

  end(): void {
    if (this.scene === null) return;
    this.dress(this.scene, false);
    this.scene = null;
    this.camera.giveBack();
  }

  /** Moves the scene on. Returns what should be heard, or null when nothing is playing. */
  update(dt: number): Moment | null {
    const { scene } = this;
    if (scene === null) return null;
    const before = this.clock;
    this.clock = Math.max(0, before) + (before < 0 ? 0 : dt);
    scene.act(this.cats[scene.star], this.clock, dt);
    this.camera.frame(scene.shot(this.clock));
    return {
      sounds: soundsBetween(scene.cues, before, this.clock),
      purring: this.clock < scene.purrSeconds,
    };
  }

  /** Puts out the scene's props and leaves the winner alone in the house, or undoes that. */
  private dress(scene: Scene, on: boolean): void {
    scene.set.visible = on;
    this.stage.scene.background = on ? SKY : this.indoors;
    for (const thing of this.clutter) thing.visible = !on;
    for (const id of CAT_IDS) {
      this.cats[id].object.visible = !on || id === scene.star;
      this.cats[id].mirrored = false;
    }
  }
}
