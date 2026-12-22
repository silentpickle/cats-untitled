import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { GTAOPass } from "three/addons/postprocessing/GTAOPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";

const EFFECTS = {
  samples: 4,
  /** Contact shadows: how far a corner darkens, in metres, and how strongly. */
  contact: { radius: 0.32, distanceExponent: 1.4, thickness: 0.6, scale: 1.15, samples: 12 },
  contactBlend: 0.9,
  bloom: { strength: 0.18, radius: 0.5, threshold: 1.6 },
} as const;

/** Set on anything see-through or layered (glass, rings, fur): it must not darken what is behind it. */
export const NO_CONTACT_SHADOW = "noContactShadow";

/** Contact shadows are worked out from solid things only, so the flagged ones sit that pass out. */
class ContactShadows extends GTAOPass {
  constructor(
    private readonly world: THREE.Scene,
    camera: THREE.Camera,
  ) {
    super(world, camera);
    this.updateGtaoMaterial(EFFECTS.contact);
    this.blendIntensity = EFFECTS.contactBlend;
  }

  override render(...args: Parameters<GTAOPass["render"]>): void {
    const hidden: THREE.Object3D[] = [];
    this.world.traverseVisible((object) => {
      if (object.userData[NO_CONTACT_SHADOW] === true) {
        hidden.push(object);
      }
    });
    hidden.forEach((object) => {
      object.visible = false;
    });
    super.render(...args);
    hidden.forEach((object) => {
      object.visible = true;
    });
  }
}

export interface Effects {
  resize(width: number, height: number, pixelRatio: number): void;
  render(): void;
  dispose(): void;
}

export function createEffects(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.Camera,
): Effects {
  const target = new THREE.WebGLRenderTarget(1, 1, {
    type: THREE.HalfFloatType,
    samples: EFFECTS.samples,
  });
  const composer = new EffectComposer(renderer, target);
  const { strength, radius, threshold } = EFFECTS.bloom;
  composer.addPass(new RenderPass(scene, camera));
  composer.addPass(new ContactShadows(scene, camera));
  composer.addPass(new UnrealBloomPass(new THREE.Vector2(1, 1), strength, radius, threshold));
  composer.addPass(new OutputPass());
  return {
    resize: (width, height, pixelRatio) => {
      composer.setPixelRatio(pixelRatio);
      composer.setSize(width, height);
    },
    render: () => {
      composer.render();
    },
    dispose: () => {
      composer.passes.forEach((pass) => {
        pass.dispose();
      });
      composer.dispose();
    },
  };
}
