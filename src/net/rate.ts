/** Says when to send again, `perSecond` times a second at any frame rate. Never bursts out a backlog. */
export class SendRate {
  private readonly interval: number;
  private waited = 0;

  constructor(perSecond: number) {
    if (!(perSecond > 0)) {
      throw new Error(`SendRate: perSecond must be above zero, got ${String(perSecond)}`);
    }
    this.interval = 1 / perSecond;
  }

  /** Adds `dt` seconds; true when a message is due now. */
  due(dt: number): boolean {
    this.waited += dt;
    if (this.waited < this.interval) {
      return false;
    }
    this.waited = Math.min(this.waited - this.interval, this.interval);
    return true;
  }
}
