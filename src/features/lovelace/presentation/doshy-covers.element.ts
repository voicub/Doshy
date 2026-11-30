import { COVERS_SPEC } from '@/features/lovelace/domain/doshy-covers.spec';
import type { CardContext } from '@/features/lovelace/domain/lovelace-context.utils';
import { entityRows } from '@/features/lovelace/domain/lovelace-entity.utils';
import { esc } from '@/features/lovelace/domain/lovelace-html.utils';
import {
  coverCaps,
  coverKind,
  coverPose,
  dragAxis,
  poseText,
  positionFor,
  tiltOf,
} from '@/features/lovelace/domain/lovelace-media-covers.utils';
import { shownValue, type Pending } from '@/features/lovelace/domain/lovelace-media-slider.utils';
import { coverArt } from '@/features/lovelace/presentation/covers-art.utils';
import { COVERS_CSS } from '@/features/lovelace/presentation/covers-styles.constants';
import {
  coversHtml,
  type CoverRow,
  type CoversModel,
} from '@/features/lovelace/presentation/covers-view.utils';
import { defineCard } from '@/features/lovelace/presentation/card-define.runtime';
import { DoshyBase, type CardConfig } from '@/features/lovelace/presentation/doshy-base.element';
import { SLIDER_CSS } from '@/features/lovelace/presentation/media-slider-styles.constants';
import {
  bindSliders,
  setSliderFraction,
  Throttle,
  type SliderPhase,
} from '@/features/lovelace/presentation/media-slider.runtime';

type CoverOptions = { entity: string; name?: string; kind?: string; invert?: boolean };
type CoversConfig = CardConfig & {
  layout?: 'cards' | 'list' | 'compact';
  drag?: string;
  throttle?: number;
  invert_position?: boolean;
};

const DEFAULT_THROTTLE = 250;
const PCT = 100;

class DoshyCovers extends DoshyBase<CoversConfig> {
  static override spec = COVERS_SPEC;

  private readonly throttle = new Throttle(DEFAULT_THROTTLE);
  private readonly held = new Map<string, Pending>();

  constructor() {
    super();
    bindSliders(this.shell, {
      busy: (on) => (this.busy = on),
      change: (el, f, phase) => this.slide(el, f, phase),
    });
    this.shell.addEventListener('click', (e) => this.onCmd(e));
  }

  protected override extraCss(): string {
    return SLIDER_CSS + COVERS_CSS;
  }

  protected override onConfig(cfg: CoversConfig): void {
    this.throttle.setInterval(typeof cfg.throttle === 'number' ? cfg.throttle : DEFAULT_THROTTLE);
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.throttle.dispose();
  }

  private options(): CoverOptions[] {
    const rows = new Map<string, CoverOptions>();
    for (const r of [
      ...entityRows<CoverOptions>(this.cfg.entities),
      ...entityRows<CoverOptions>(this.cfg.covers),
    ])
      rows.set(r.entity, { ...rows.get(r.entity), ...r });
    return [...rows.values()];
  }

  protected override entityIds(): string[] {
    return [...super.entityIds(), ...this.options().map((o) => o.entity)];
  }

  private rows(ctx: CardContext): CoverRow[] {
    const now = Date.now();
    return this.options().map((o) => {
      const st = ctx.st(o.entity);
      const invert = (o.invert ?? this.cfg.invert_position) === true;
      const kind = coverKind(st?.attributes.device_class, o.kind);
      const pose = coverPose(st, invert);
      const reported = pose.open === null ? null : pose.open / PCT;
      const tiltReported = tiltOf(st);
      const tilt = shownValue(
        tiltReported === null ? null : tiltReported / PCT,
        this.held.get(`tilt:${o.entity}`),
        now,
      );
      return {
        id: o.entity,
        name: o.name ?? ctx.name(o.entity),
        kind,
        invert,
        caps: coverCaps(st),
        pose,
        open: shownValue(reported, this.held.get(`pos:${o.entity}`), now) ?? 0,
        tilt,
        axis: dragAxis(kind, this.cfg.drag),
      };
    });
  }

  protected override content(ctx: CardContext): string {
    const options = this.options();
    if (!options.length) return `<div class="dc-empty">${esc('Choose the covers to show.')}</div>`;
    const layout =
      this.cfg.layout === 'list' || this.cfg.layout === 'compact' ? this.cfg.layout : 'cards';
    const model: CoversModel = { rows: this.rows(ctx), layout };
    return coversHtml(ctx, this.cfg, model);
  }

  private service(
    service: string,
    target: string | string[],
    data: Record<string, unknown> = {},
  ): void {
    this.call('cover', service, data, { entity_id: target });
  }

  private onCmd(e: Event): void {
    const btn = (e.target as Element | null)?.closest<HTMLElement>('[data-cmd]');
    if (!btn) return;
    const el = btn.dataset.el ?? '';
    const id = btn.dataset.entity ?? '';
    if (el && id && this.cfg.elements?.[el]?.tap_action) return this.fire(el, id, 'tap_action');
    const cmd = btn.dataset.cmd ?? '';
    if (cmd === 'open' || cmd === 'stop' || cmd === 'close')
      return this.service(`${cmd}_cover`, id);
    const states = this.hass?.states ?? {};
    const need =
      cmd === 'all-open'
        ? 'open'
        : cmd === 'all-stop'
          ? 'stop'
          : cmd === 'all-close'
            ? 'close'
            : null;
    if (!need) return;
    const targets = this.options()
      .filter((o) => coverCaps(states[o.entity])[need])
      .map((o) => o.entity);
    if (targets.length) this.service(`${need}_cover`, targets);
  }

  /** The drag of a picture, a position slider or a tilt slider: preview at once, send throttled, send the last value when the drag ends. */
  private slide(el: HTMLElement, fraction: number, phase: SliderPhase): void {
    const wrap = el.closest<HTMLElement>('[data-cover]');
    const art = wrap?.querySelector<HTMLElement>('.cv-art');
    if (phase === 'cancel') {
      art?.classList.remove('drag');
      this.requestPaint();
      return;
    }
    const id = el.dataset.entity ?? '';
    const kind = coverKind(undefined, wrap?.dataset.kind);
    const tilt = wrap?.dataset.tilt ? Number(wrap.dataset.tilt) : null;
    art?.classList.toggle('drag', phase !== 'end');
    setSliderFraction(el, fraction);
    const svg = wrap?.querySelector('.cv-svg');
    if (el.dataset.slider === 'pos') {
      if (svg) svg.innerHTML = coverArt(kind, fraction, tilt);
      const text = wrap?.querySelector('.cv-state');
      if (text)
        text.textContent = poseText({
          open: fraction * PCT,
          exact: true,
          motion: null,
          state: fraction > 0 ? 'open' : 'closed',
        });
      const position = positionFor(fraction, wrap?.dataset.invert === '1');
      if (phase !== 'start')
        this.throttle.run(`pos:${id}`, position, () =>
          this.service('set_cover_position', id, { position }),
        );
      if (phase === 'end') {
        this.throttle.finish(`pos:${id}`);
        this.held.set(`pos:${id}`, { value: fraction, at: Date.now() });
      }
    } else {
      const position = Math.round(fraction * PCT);
      if (svg && wrap) {
        const open = Number(wrap.querySelector<HTMLElement>('[data-slider="pos"]')?.dataset.v);
        svg.innerHTML = coverArt(kind, Number.isFinite(open) ? open : 0, fraction);
        wrap.dataset.tilt = String(fraction);
      }
      if (phase !== 'start')
        this.throttle.run(`tilt:${id}`, position, () =>
          this.service('set_cover_tilt_position', id, { tilt_position: position }),
        );
      if (phase === 'end') {
        this.throttle.finish(`tilt:${id}`);
        this.held.set(`tilt:${id}`, { value: fraction, at: Date.now() });
      }
    }
    if (phase === 'end') this.requestPaint();
  }
}

defineCard(DoshyCovers);
