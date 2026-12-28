import * as THREE from "three";
import type { Rect } from "../sim/types";
import { createEffects, type Effects } from "./effects";
import { lightScene } from "./lighting";
import { FrameWatch, type GraphicsSettings, type Quality } from "./quality";

const LOOK = {
  background: 0x2b2a33,
  exposure: 0.95,
  fieldOfView: 38,
  near: 1,
  far: 60,
  maxPixelRatio: 2,
  shadowMapSize: 4096,
} as const;

export interface Stage {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;
  resize(): void;
  /** Draws a frame. `dt` is the real time since the last one, used to notice a struggling machine. */
  render(dt: number): void;
  /** Draws everything once, in view or not, so nothing is left to upload when the camera first moves. */
  warmUp(): void;
  /** Called now with the current quality, and again if it drops. */
  onQuality(listener: (quality: Quality) => void): void;
}

/** A phone or tablet: worked by touch, with no mouse. */
function touchOnly(): boolean {
  return window.matchMedia("(hover: none) and (pointer: coarse)").matches;
}

/** Calls `draw` with off-screen objects included. */
function withoutCulling(scene: THREE.Scene, draw: () => void): void {
  const culled: THREE.Object3D[] = [];
  scene.traverse((object) => {
    if (object.frustumCulled) culled.push(object);
  });
  for (const object of culled) object.frustumCulled = false;
  draw();
  for (const object of culled) object.frustumCulled = true;
}

function startingQuality(settings: GraphicsSettings): Quality {
  if (settings.quality !== "auto") {
    return settings.quality;
  }
  return touchOnly() ? "low" : "high";
}

function makeRenderer(canvas: HTMLCanvasElement): THREE.WebGLRenderer {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = LOOK.exposure;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, LOOK.maxPixelRatio));
  return renderer;
}

class HouseStage implements Stage {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(LOOK.fieldOfView, 1, LOOK.near, LOOK.far);
  private quality: Quality;
  private effects: Effects | null = null;
  private readonly watch: FrameWatch;
  private readonly listeners: ((quality: Quality) => void)[] = [];

  constructor(
    private readonly canvas: HTMLCanvasElement,
    bounds: Rect,
    private readonly settings: GraphicsSettings,
  ) {
    this.renderer = makeRenderer(canvas);
    this.quality = startingQuality(settings);
    this.watch = new FrameWatch(settings);
    this.scene.background = new THREE.Color(LOOK.background);
    lightScene(this.scene, this.renderer, bounds, LOOK.shadowMapSize);
    if (this.quality === "high") {
      this.effects = createEffects(this.renderer, this.scene, this.camera);
    }
    this.resize();
  }

  onQuality(listener: (quality: Quality) => void): void {
    this.listeners.push(listener);
    listener(this.quality);
  }

  resize(): void {
    const width = this.canvas.clientWidth;
    const height = this.canvas.clientHeight;
    if (width === 0 || height === 0) {
      return;
    }
    this.renderer.setSize(width, height, false);
    this.effects?.resize(width, height, this.renderer.getPixelRatio());
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  render(dt: number): void {
    this.draw();
    if (this.effects === null) {
      return;
    }
    if (this.settings.quality === "auto" && this.watch.tooSlow(dt)) {
      this.dropQuality();
    }
  }

  warmUp(): void {
    withoutCulling(this.scene, () => {
      this.draw();
    });
  }

  private draw(): void {
    if (this.effects === null) {
      this.renderer.render(this.scene, this.camera);
      return;
    }
    this.effects.render();
  }

  /** One way only: going back up would bring the slowness back, and the picture would flicker between. */
  private dropQuality(): void {
    this.quality = "low";
    this.effects?.dispose();
    this.effects = null;
    this.listeners.forEach((listener) => {
      listener(this.quality);
    });
  }
}

export function createStage(
  canvas: HTMLCanvasElement,
  bounds: Rect,
  settings: GraphicsSettings,
): Stage {
  return new HouseStage(canvas, bounds, settings);
}
