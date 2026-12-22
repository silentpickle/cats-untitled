/**
 * How high a cat is off the floor, frame by frame. Cats leap onto and off furniture instead of sliding up
 * it, and bound along while they have the zoomies. Only drawing: the rules know nothing about height.
 */

const LEAP = {
  /** A smaller change of floor height than this is walked over, not jumped. */
  step: 0.12,
  stepEase: 14,
  /** Seconds in the air: a base, plus some per metre climbed or dropped. */
  seconds: 0.34,
  secondsPerMetre: 0.12,
  /** Height of the arc above the straight line between take-off and landing. */
  arc: 0.24,
  arcPerMetre: 0.3,
  /** How quickly the landing height follows the floor if the cat turns in mid-air. */
  aimEase: 22,
  boundSeconds: 0.32,
  boundArc: 0.2,
  /** Running time between bounds at full tilt. */
  boundEvery: 0.28,
  /** Zoom at which the bounding starts. */
  boundZoom: 0.85,
} as const;

/** y = ARC_SCALE * t * (1 - t) peaks at 1, half way through the leap. */
const ARC_SCALE = 4;
const HALF = 0.5;

export interface LeapView {
  /** Height of the floor under the cat, and a little way ahead of its nose. */
  readonly ground: number;
  readonly ahead: number;
  readonly moving: boolean;
  readonly zoom: number;
}

interface Flight {
  readonly from: number;
  readonly seconds: number;
  readonly arc: number;
  to: number;
  clock: number;
}

function ease(rate: number, dt: number): number {
  return 1 - Math.exp(-rate * dt);
}

export class Leap {
  private flight: Flight | null = null;
  private level = 0;
  /** Starts full, so the first bound comes the moment a cat hits its stride. */
  private sinceBound: number = LEAP.boundEvery;

  /** Metres above the floor of the house. */
  get height(): number {
    return this.level;
  }

  get airborne(): boolean {
    return this.flight !== null;
  }

  /** Seconds the current leap takes, or zero on the ground. */
  get seconds(): number {
    return this.flight?.seconds ?? 0;
  }

  /** 1 at take-off through 0 at the top to -1 at landing; 0 on the ground. */
  get rise(): number {
    if (this.flight === null) return 0;
    return 1 - this.flight.clock / (this.flight.seconds * HALF);
  }

  /** Moves on by `dt`; returns true on the frame the cat lands. */
  update(view: LeapView, dt: number): boolean {
    if (this.flight !== null) return this.fly(this.flight, view, dt);
    const goal = view.moving ? view.ahead : view.ground;
    if (Math.abs(goal - this.level) > LEAP.step) {
      this.jumpTo(goal);
      return false;
    }
    this.level += (view.ground - this.level) * ease(LEAP.stepEase, dt);
    this.maybeBound(view, dt);
    return false;
  }

  private jumpTo(to: number): void {
    const climb = Math.abs(to - this.level);
    this.flight = {
      from: this.level,
      to,
      clock: 0,
      seconds: LEAP.seconds + climb * LEAP.secondsPerMetre,
      arc: LEAP.arc + climb * LEAP.arcPerMetre,
    };
  }

  private maybeBound(view: LeapView, dt: number): void {
    const zooming = view.moving && view.zoom >= LEAP.boundZoom;
    this.sinceBound = zooming ? this.sinceBound + dt : LEAP.boundEvery;
    if (!zooming || this.sinceBound < LEAP.boundEvery) return;
    this.sinceBound = 0;
    this.flight = {
      from: this.level,
      to: this.level,
      clock: 0,
      seconds: LEAP.boundSeconds,
      arc: LEAP.boundArc,
    };
  }

  private fly(flight: Flight, view: LeapView, dt: number): boolean {
    flight.clock += dt;
    const done = Math.min(1, flight.clock / flight.seconds);
    const landing = done > HALF || !view.moving ? view.ground : view.ahead;
    flight.to += (landing - flight.to) * ease(LEAP.aimEase, dt);
    const line = flight.from + (flight.to - flight.from) * done;
    this.level = line + flight.arc * ARC_SCALE * done * (1 - done);
    if (done < 1) return false;
    this.flight = null;
    return true;
  }
}
