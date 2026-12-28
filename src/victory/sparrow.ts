import * as THREE from "three";
import { loadProp } from "../render/props";

const FLAP = { perSecond: 13, angle: 0.95, lift: 0.25 } as const;
const HOP = { every: 2.9, seconds: 0.26, height: 0.035, turn: 0.7 } as const;
/** Birds look about in jerks: a new direction every so often, reached at once. */
const LOOK = { every: 0.83, reach: 0.75, ease: 22, spread: 2.399, nod: 0.16 } as const;
const FULL_TURN = Math.PI + Math.PI;

function part(model: THREE.Object3D, name: string): THREE.Object3D {
  const found = model.getObjectByName(name);
  if (found === undefined) {
    throw new Error(`the sparrow has no ${name}`);
  }
  return found;
}

/** A house sparrow that can fly, perch, hop and look about. Its origin is between its feet. */
export class Sparrow {
  readonly object = new THREE.Group();
  private readonly head: THREE.Object3D;
  private readonly folded: readonly THREE.Object3D[];
  private readonly open: readonly [THREE.Object3D, THREE.Object3D];

  private constructor(private readonly body: THREE.Object3D) {
    this.head = part(body, "Head");
    this.folded = [part(body, "WingL"), part(body, "WingR")];
    this.open = [part(body, "WingOpenL"), part(body, "WingOpenR")];
    body.traverse((child) => {
      child.castShadow = true;
      child.receiveShadow = true;
    });
    this.object.add(body);
  }

  static async load(): Promise<Sparrow> {
    return new Sparrow(await loadProp("sparrow"));
  }

  fly(clock: number): void {
    this.spread(true);
    const beat = Math.sin(clock * FLAP.perSecond * FULL_TURN);
    const [left, right] = this.open;
    left.rotation.z = FLAP.lift + beat * FLAP.angle;
    right.rotation.z = -left.rotation.z;
    this.body.position.y = 0;
    this.head.rotation.set(0, 0, 0);
  }

  /** `clock` is seconds since it landed. */
  perch(clock: number, dt: number): void {
    this.spread(false);
    const hops = Math.floor(clock / HOP.every);
    const into = Math.min(1, (clock % HOP.every) / HOP.seconds);
    const jumping = hops > 0 && into < 1;
    this.body.position.y = jumping ? Math.sin(Math.PI * into) * HOP.height : 0;
    const facing = Math.sin(hops * LOOK.spread) * HOP.turn;
    const before = Math.sin((hops - 1) * LOOK.spread) * HOP.turn;
    this.body.rotation.y = hops > 0 ? before + (facing - before) * into : facing;
    this.lookAbout(clock, dt);
  }

  private lookAbout(clock: number, dt: number): void {
    const glance = Math.floor(clock / LOOK.every);
    const ease = 1 - Math.exp(-LOOK.ease * dt);
    const { rotation } = this.head;
    rotation.y += (Math.sin(glance * LOOK.spread) * LOOK.reach - rotation.y) * ease;
    rotation.x += (Math.cos(glance * LOOK.spread) * LOOK.nod - rotation.x) * ease;
  }

  private spread(flying: boolean): void {
    for (const wing of this.folded) wing.visible = !flying;
    for (const wing of this.open) wing.visible = flying;
  }
}
