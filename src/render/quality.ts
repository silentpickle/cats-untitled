/** How much drawing to do: `high` adds contact shadows, glow and deep fur; `low` keeps phones smooth. */
export type Quality = "high" | "low";

export interface GraphicsSettings {
  readonly quality: Quality | "auto";
  /** On `auto`, the picture drops to `low` when it averages fewer frames a second than this. */
  readonly minFps: number;
  /** Seconds each average covers. */
  readonly watchSeconds: number;
  readonly furShellsHigh: number;
  readonly furShellsLow: number;
}

/** Loading and compiling shaders makes the first moments slow on any machine, so they do not count. */
const WARM_UP_SECONDS = 3;

/** Watches the frame rate and says once when the machine cannot keep up with `high`. */
export class FrameWatch {
  private warmUpLeft = WARM_UP_SECONDS;
  private elapsed = 0;
  private frames = 0;

  constructor(private readonly settings: Pick<GraphicsSettings, "minFps" | "watchSeconds">) {}

  /** Call once a frame; true when the last stretch ran slower than the setting allows. */
  tooSlow(dt: number): boolean {
    if (this.warmUpLeft > 0) {
      this.warmUpLeft -= dt;
      return false;
    }
    this.elapsed += dt;
    this.frames += 1;
    if (this.elapsed < this.settings.watchSeconds) {
      return false;
    }
    const fps = this.frames / this.elapsed;
    this.elapsed = 0;
    this.frames = 0;
    return fps < this.settings.minFps;
  }
}
