import { dragPct } from '@/features/lovelace/domain/look.adapter';
import type { Hass } from '@/features/lovelace/domain/lovelace-hass.model';
import {
  DIM_THROTTLE_MS,
  dragPctX,
  glowLevel,
  kelvinRange,
  paletteFor,
  sliderToKelvin,
  stepPct,
  wheelColorAt,
} from '@/features/lovelace/domain/lovelace-home-light.utils';
import { ThrottleBank } from '@/features/lovelace/domain/lovelace-home-throttle.utils';
import type { DragHandler } from '@/features/lovelace/presentation/doshy-base.element';

// What moves a light: the dim drag on an orb (vertical on orbs, horizontal on rows and tiles), the arrow keys, and the controls of the picker panel (brightness and colour
// temperature sliders, the colour wheel, the palette chips). Everything that streams values goes through one throttle per light and control: a call at once, then at most one every
// DIM_THROTTLE_MS with the newest value, and a last one on release.

type Dispatch = { service: string; data: Record<string, unknown>; entity: string };

export type ControlsHost = {
  hass(): Hass | undefined;
  call(
    domain: string,
    service: string,
    data: Record<string, unknown>,
    target: Record<string, unknown>,
  ): void;
  /** hold repaints while a control is being dragged, resume (and repaint) when it ends */ hold(
    busy: boolean,
  ): void;
  /** the brightness the user just set, kept on show until Home Assistant reports it */ settled(
    entity: string,
    pct: number,
  ): void;
  /** the brightness to count from (the one just set, else the reported one), null when off */ level(
    entity: string,
  ): number | null;
};

const sameDispatch = (a: Dispatch, b: Dispatch): boolean =>
  a.entity === b.entity &&
  a.service === b.service &&
  JSON.stringify(a.data) === JSON.stringify(b.data);

/** The orb or row follows the finger at once: its brightness number, ring, glow and text. */
export function liveBrightness(el: HTMLElement, pct: number): void {
  const li = el.closest<HTMLElement>('.li') ?? el;
  li.style.setProperty('--pct', String(pct));
  li.style.setProperty('--lvl', String(glowLevel(true, pct)));
  const level = li.querySelector('.li-level');
  if (level) level.textContent = `${pct}%`;
}

export class LightControls {
  private readonly bank: ThrottleBank<Dispatch>;

  constructor(private readonly host: ControlsHost) {
    this.bank = new ThrottleBank<Dispatch>(
      (_key, d) => this.host.call('light', d.service, d.data, { entity_id: d.entity }),
      DIM_THROTTLE_MS,
      sameDispatch,
    );
  }

  /** Set the brightness (1..100), throttled. */
  dim(entity: string, pct: number): void {
    this.bank.push(`${entity}|dim`, { service: 'turn_on', data: { brightness_pct: pct }, entity });
  }

  /** Any other attribute (`color_temp_kelvin`, `hs_color`), throttled per light. */
  set(entity: string, data: Record<string, unknown>, kind: string): void {
    this.bank.push(`${entity}|${kind}`, { service: 'turn_on', data, entity });
  }

  flush(entity: string, kind: string): void {
    this.bank.flush(`${entity}|${kind}`);
  }

  /** The drag on an orb, row or tile (`axis` from its `data-axis`). A light that is off turns on when dragged up or to the right. */
  dimDrag(el: HTMLElement, entity: string, startPct: number, wasOn: boolean): DragHandler {
    const horizontal = el.dataset.axis === 'x';
    const span = el.getBoundingClientRect().width;
    const li = el.closest<HTMLElement>('.li');
    let last = startPct;
    // a swipe across the dim axis is the page scrolling (the orb is touch-action pan-x or pan-y): it never changes the brightness
    let engaged = false;
    return {
      start: () => {
        el.classList.add('dragging');
        li?.classList.add('dragging');
      },
      move: (dx, dy) => {
        const along = Math.abs(horizontal ? dx : dy);
        const across = Math.abs(horizontal ? dy : dx);
        if (!engaged && across > along) return;
        engaged = true;
        last = horizontal ? dragPctX(startPct, dx, span) : dragPct(startPct, dy);
        liveBrightness(el, last);
        if (wasOn || last > 1) this.dim(entity, last);
      },
      end: () => {
        this.bank.flush(`${entity}|dim`);
        el.classList.remove('dragging');
        li?.classList.remove('dragging');
        if (engaged) this.host.settled(entity, last);
      },
    };
  }

  /** Arrow keys on a focused orb. */
  key(e: KeyboardEvent): void {
    const el = (e.target as Element | null)?.closest<HTMLElement>('.act[data-drag]');
    const entity = el?.dataset.entity;
    if (!el || !entity) return;
    const dir =
      e.key === 'ArrowUp' || e.key === 'ArrowRight'
        ? 1
        : e.key === 'ArrowDown' || e.key === 'ArrowLeft'
          ? -1
          : 0;
    if (!dir) return;
    e.preventDefault();
    const next = stepPct(this.host.level(entity) ?? 0, dir);
    liveBrightness(el, next);
    this.dim(entity, next);
    this.host.settled(entity, next);
  }

  /** Listeners of the picker panel (sliders, wheel, palette chips), attached once to the card's root. */
  bindPicker(shell: HTMLElement): void {
    const slider = (e: Event): HTMLInputElement | null =>
      (e.target as Element | null)?.closest<HTMLInputElement>('input[data-range]') ?? null;
    shell.addEventListener('pointerdown', (e) => {
      if (slider(e)) this.holdUntilUp();
    });
    shell.addEventListener('input', (e) => {
      const el = slider(e);
      const entity = el?.dataset.entity;
      if (!el || !entity) return;
      const v = Number(el.value);
      const out = el.parentElement?.querySelector('output');
      if (el.dataset.range === 'brightness') {
        this.dim(entity, Math.round(v));
        this.host.settled(entity, Math.round(v));
        if (out) out.textContent = `${Math.round(v)}%`;
      } else {
        const [lo, hi] = kelvinRange(this.host.hass()?.states[entity]);
        const kelvin = sliderToKelvin(v / 1000, lo, hi);
        this.set(entity, { color_temp_kelvin: kelvin }, 'kelvin');
        if (out) out.textContent = `${kelvin} K`;
      }
    });
    shell.addEventListener('change', (e) => {
      const el = slider(e);
      const entity = el?.dataset.entity;
      if (!el || !entity) return;
      this.flush(entity, el.dataset.range === 'brightness' ? 'dim' : 'kelvin');
      this.host.hold(false);
    });
    shell.addEventListener('click', (e) => {
      const chip = (e.target as Element | null)?.closest<HTMLElement>('[data-swatch]');
      const entity = chip?.dataset.entity;
      if (!chip || !entity) return;
      const found = paletteFor(this.host.hass()?.states[entity]).find(
        (c) => c.id === chip.dataset.swatch,
      );
      if (found) this.host.call('light', 'turn_on', found.data, { entity_id: entity });
    });
    shell.addEventListener('pointerdown', (e) => this.wheelDown(e as PointerEvent));
  }

  private holdUntilUp(): void {
    this.host.hold(true);
    const up = (): void => {
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      this.host.hold(false);
    };
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
  }

  private wheelDown(e: PointerEvent): void {
    const wheel = (e.target as Element | null)?.closest<HTMLElement>('[data-wheel]');
    const entity = wheel?.dataset.entity;
    if (!wheel || !entity) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    this.host.hold(true);
    const r = wheel.getBoundingClientRect();
    const radius = r.width / 2;
    const thumb = wheel.querySelector<HTMLElement>('.wheel-thumb');
    const pick = (ev: PointerEvent): void => {
      const { h, s } = wheelColorAt(
        r.left + radius,
        r.top + r.height / 2,
        ev.clientX,
        ev.clientY,
        radius,
      );
      if (thumb) {
        const a = (h * Math.PI) / 180;
        const d = (s / 100) * radius;
        thumb.style.transform = `translate(${(d * Math.sin(a)).toFixed(1)}px, ${(-d * Math.cos(a)).toFixed(1)}px)`;
      }
      this.set(entity, { hs_color: [h, s] }, 'hs');
    };
    const up = (): void => {
      window.removeEventListener('pointermove', pick);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      this.flush(entity, 'hs');
      this.host.hold(false);
    };
    window.addEventListener('pointermove', pick);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    pick(e);
  }
}
