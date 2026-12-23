import {
  keyedFraction,
  sliderFraction,
  throttleDecision,
} from '@/features/lovelace/domain/lovelace-media-slider.utils';

// Draggable sliders for the cards (seek bar, volume, blind position, tilt). Any element with `data-slider="<id>"` is one: `data-vertical="1"` drags up and down, `data-invert="1"`
// flips the axis, `data-v` is its value 0..1 and `data-key` the keyboard step (a fraction). Markup carries `--v` (the fill) and the card keeps it in step while dragging. Pointer
// events with capture: a tap or a drag, mouse, touch or pen; arrow keys, Home and End; a scroll gesture that takes over cancels without committing.

export type SliderPhase = 'start' | 'move' | 'end' | 'cancel';
export type SliderHost = {
  /** a drag is running: the card does not repaint until it ends */ busy(on: boolean): void;
  /** the slider moved to `fraction` (0..1): update previews on `start` and `move`, commit on `end`, restore on `cancel` */ change(
    el: HTMLElement,
    fraction: number,
    phase: SliderPhase,
  ): void;
};

const SLOP = 5;
const DEFAULT_KEY_STEP = 0.02;

/** Show a value on a slider: the fill variable and the value the keyboard starts from. */
export function setSliderFraction(el: HTMLElement, fraction: number): void {
  el.style.setProperty('--v', String(Math.round(fraction * 10000) / 10000));
  el.dataset.v = String(fraction);
}

function fractionAt(el: HTMLElement, e: PointerEvent): number {
  const r = el.getBoundingClientRect();
  const invert = el.dataset.invert === '1';
  return el.dataset.vertical === '1'
    ? sliderFraction(e.clientY, r.top, r.height, invert)
    : sliderFraction(e.clientX, r.left, r.width, invert);
}

export function bindSliders(shell: HTMLElement, host: SliderHost): void {
  shell.addEventListener('pointerdown', (e) => {
    const down = e as PointerEvent;
    const el = (down.target as Element | null)?.closest<HTMLElement>('[data-slider]');
    if (!el || el.dataset.disabled === '1' || (down.pointerType === 'mouse' && down.button !== 0))
      return;
    const x0 = down.clientX;
    const y0 = down.clientY;
    let dragging = false;
    try {
      el.setPointerCapture(down.pointerId);
    } catch {
      // a synthetic pointer without an active id: events still arrive on the element
    }
    const begin = (ev: PointerEvent) => {
      if (dragging) return;
      dragging = true;
      host.busy(true);
      host.change(el, fractionAt(el, ev), 'start');
    };
    const move = (ev: PointerEvent) => {
      if (!dragging) {
        const dx = ev.clientX - x0;
        const dy = ev.clientY - y0;
        if (Math.hypot(dx, dy) <= SLOP) return;
        // a swipe across the slider's axis is the page scrolling (the slider is touch-action pan-y or pan-x), not a drag: let it go without touching the value
        if (
          ev.pointerType === 'touch' &&
          (el.dataset.vertical === '1') !== Math.abs(dy) > Math.abs(dx)
        )
          return finish(ev, true);
      }
      begin(ev);
      host.change(el, fractionAt(el, ev), 'move');
    };
    const finish = (ev: PointerEvent, cancelled: boolean) => {
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', cancel);
      if (!dragging && !cancelled) begin(ev);
      if (!dragging) return;
      host.change(el, fractionAt(el, ev), cancelled ? 'cancel' : 'end');
      host.busy(false);
    };
    const up = (ev: PointerEvent) => finish(ev, false);
    const cancel = (ev: PointerEvent) => finish(ev, true);
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', cancel);
  });
  shell.addEventListener('keydown', (e) => {
    const key = e as KeyboardEvent;
    const el = (key.target as Element | null)?.closest<HTMLElement>('[data-slider]');
    if (!el || el.dataset.disabled === '1') return;
    const now = Number(el.dataset.v) || 0;
    const step = Number(el.dataset.key) || DEFAULT_KEY_STEP;
    const to =
      key.key === 'ArrowRight' || key.key === 'ArrowUp'
        ? keyedFraction(now, 1, step)
        : key.key === 'ArrowLeft' || key.key === 'ArrowDown'
          ? keyedFraction(now, -1, step)
          : key.key === 'Home'
            ? 0
            : key.key === 'End'
              ? 1
              : null;
    if (to === null) return;
    key.preventDefault();
    setSliderFraction(el, to);
    host.change(el, to, 'end');
  });
}

/**
 * Sends at most one call per `ms` per key while a slider is dragged, always the latest value, and never the same value twice in a row. `finish` sends the pending value now and
 * forgets what was sent (the end of a drag: the next drag may send the same value again).
 */
export class Throttle {
  private readonly last = new Map<string, number>();
  private readonly timers = new Map<string, number>();
  private readonly latest = new Map<string, { value: number; send: () => void }>();
  private readonly sent = new Map<string, number>();

  constructor(private ms: number) {}

  setInterval(ms: number): void {
    this.ms = ms;
  }

  run(key: string, value: number, send: () => void): void {
    this.latest.set(key, { value, send });
    const d = throttleDecision(this.last.get(key) ?? null, Date.now(), this.ms);
    if (d.sendNow) return this.flush(key);
    if (!this.timers.has(key))
      this.timers.set(
        key,
        window.setTimeout(() => this.flush(key), d.waitMs),
      );
  }

  private flush(key: string): void {
    window.clearTimeout(this.timers.get(key));
    this.timers.delete(key);
    const next = this.latest.get(key);
    this.latest.delete(key);
    if (!next || next.value === this.sent.get(key)) return;
    this.last.set(key, Date.now());
    this.sent.set(key, next.value);
    next.send();
  }

  finish(key: string): void {
    this.flush(key);
    this.sent.delete(key);
  }

  dispose(): void {
    this.timers.forEach((t) => window.clearTimeout(t));
    this.timers.clear();
    this.latest.clear();
    this.sent.clear();
  }
}
