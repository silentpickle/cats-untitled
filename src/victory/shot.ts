import type * as THREE from "three";

export interface Point {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

/** Where the camera stands for a scene and what it must fit in. */
export interface Shot {
  readonly eye: Point;
  readonly look: Point;
  /** Metres across and up, at `look`, that stay in the picture on any screen. */
  readonly width: number;
  readonly height: number;
  /** Anything nearer than this is not drawn: it cuts away the wall or tub the camera looks through. */
  readonly near: number;
}

const HALF = 0.5;
const TWO = 2;
const HALF_TURN_DEGREES = 180;
/** The result card covers the bottom of the screen, so the picture is slid up by this share of its height. */
const CARD_SHARE = 0.13;
/** Part of the screen's height left above the card. */
const CLEAR_SHARE = 1 - CARD_SHARE * TWO;

/** The vertical angle, in degrees, that fits the shot's width and height on a screen of this shape. */
export function fieldOfView(shot: Shot, aspect: number): number {
  const { eye, look } = shot;
  const range = Math.hypot(eye.x - look.x, eye.y - look.y, eye.z - look.z);
  const tall = Math.max(shot.height / CLEAR_SHARE, shot.width / aspect);
  return (TWO * Math.atan((tall * HALF) / range) * HALF_TURN_DEGREES) / Math.PI;
}

function between(from: Point, to: Point, share: number): Point {
  return {
    x: from.x + (to.x - from.x) * share,
    y: from.y + (to.y - from.y) * share,
    z: from.z + (to.z - from.z) * share,
  };
}

/** A shot part way from one to another, for a slow push in. */
export function blend(from: Shot, to: Shot, share: number): Shot {
  const mix = (a: number, b: number): number => a + (b - a) * share;
  return {
    eye: between(from.eye, to.eye, share),
    look: between(from.look, to.look, share),
    width: mix(from.width, to.width),
    height: mix(from.height, to.height),
    near: mix(from.near, to.near),
  };
}

/** Borrows the game's camera for a scene and hands it back as it was. */
export class SceneCamera {
  private readonly own: { readonly fov: number; readonly near: number };

  constructor(private readonly camera: THREE.PerspectiveCamera) {
    this.own = { fov: camera.fov, near: camera.near };
  }

  frame(shot: Shot): void {
    const { camera } = this;
    camera.position.set(shot.eye.x, shot.eye.y, shot.eye.z);
    camera.lookAt(shot.look.x, shot.look.y, shot.look.z);
    camera.fov = fieldOfView(shot, camera.aspect);
    camera.near = shot.near;
    // Sets the projection too. Sizes only matter as proportions, so height is 1.
    camera.setViewOffset(camera.aspect, 1, 0, CARD_SHARE, camera.aspect, 1);
  }

  giveBack(): void {
    this.camera.fov = this.own.fov;
    this.camera.near = this.own.near;
    this.camera.clearViewOffset();
  }
}
