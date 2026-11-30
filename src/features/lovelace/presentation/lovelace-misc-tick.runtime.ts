import { msToNextTick } from '@/features/lovelace/domain/lovelace-misc-clock.utils';

// One timeout that fires on the next whole second or minute of the wall clock, armed again by every paint. A card that is off screen does not paint, so it does not re-arm: the
// ticking stops by itself and starts again when the card is seen (its paint arms it). Cleared when the card leaves the page.

export class AlignedTick {
  private timer?: number;

  /** Call `cb` at the next `stepMs` boundary (1000 for seconds, 60000 for minutes), replacing any pending tick. */
  arm(stepMs: number, cb: () => void): void {
    this.stop();
    this.timer = window.setTimeout(cb, msToNextTick(Date.now(), stepMs));
  }

  stop(): void {
    window.clearTimeout(this.timer);
    this.timer = undefined;
  }
}
