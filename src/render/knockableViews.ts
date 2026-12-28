import * as THREE from "three";
import type { KnockableLook, KnockablePlacement } from "../house/types";
import { easeShare } from "../sim/geometry";
import type { GameState } from "../sim/types";
import { loosePiece } from "./props";

/** The model for each, and how high its middle sits off the floor when it lies on its side. */
const LOOKS: Record<KnockableLook, { readonly prop: string; readonly lying: number }> = {
  cup: { prop: "mug", lying: 0.05 },
  remote: { prop: "remote", lying: 0.03 },
  toy: { prop: "toy_mouse", lying: 0.05 },
};

const HALF = 0.5;
const FALL = { reach: 0.55, tip: Math.PI * HALF, ease: 9 } as const;

interface KnockableView {
  readonly piece: THREE.Group;
  readonly standing: THREE.Vector3;
  readonly fallen: THREE.Vector3;
}

async function makeView(item: KnockablePlacement): Promise<KnockableView> {
  const look = LOOKS[item.look];
  const piece = await loosePiece(look.prop);
  const standing = new THREE.Vector3(item.pos.x, item.height, item.pos.z);
  // Knocked things land on the floor on the camera side, where they can be seen.
  const fallen = new THREE.Vector3(item.pos.x, look.lying, item.pos.z + FALL.reach);
  piece.position.copy(standing);
  return { piece, standing, fallen };
}

/** The cup, remote and toy: upright until a cat knocks them, then lying on the floor. */
export class KnockableViews {
  readonly object = new THREE.Group();

  private constructor(private readonly views: ReadonlyMap<string, KnockableView>) {
    for (const view of views.values()) {
      this.object.add(view.piece);
    }
  }

  static async load(items: readonly KnockablePlacement[]): Promise<KnockableViews> {
    const views = await Promise.all(
      items.map(async (item) => [item.id, await makeView(item)] as const),
    );
    return new KnockableViews(new Map(views));
  }

  update(state: GameState, dt: number): void {
    const blend = easeShare(FALL.ease, dt);
    for (const item of state.knockables) {
      const view = this.views.get(item.id);
      if (view === undefined) {
        continue;
      }
      const down = item.knockedBy !== null;
      view.piece.position.lerp(down ? view.fallen : view.standing, blend);
      view.piece.rotation.z += ((down ? FALL.tip : 0) - view.piece.rotation.z) * blend;
    }
  }
}
