import { FLOORPLAN_SPEC } from '@/features/lovelace/domain/doshy-floorplan.spec';
import type { CardContext } from '@/features/lovelace/domain/lovelace-context.utils';
import { domainOf, isGone, numberOf } from '@/features/lovelace/domain/lovelace-entity.utils';
import { esc } from '@/features/lovelace/domain/lovelace-html.utils';
import {
  IDENTITY,
  clampView,
  fitWorld,
  labelPoint,
  parsePlan,
  polygonPath,
  tempColor,
  zoomAt,
  type Plan,
  type PlanDevice,
  type PlanRoom,
  type ViewTransform,
  type World,
} from '@/features/lovelace/domain/lovelace-misc-floorplan.utils';
import {
  clearLabel,
  type LabelObstacle,
} from '@/features/lovelace/domain/lovelace-misc-floorplan-label.utils';
import { valueParts } from '@/features/lovelace/domain/lovelace-misc-sensors.utils';
import { isOpen } from '@/features/lovelace/domain/lovelace-misc-state.utils';
import { isActive } from '@/features/lovelace/domain/lovelace-misc-quick.utils';
import { colorValue, styleToSvg } from '@/features/lovelace/domain/lovelace-style.utils';
import { defineCard } from '@/features/lovelace/presentation/card-define.runtime';
import {
  DoshyBase,
  type CardConfig,
  type DragHandler,
  type View,
} from '@/features/lovelace/presentation/doshy-base.element';
import { shrinkToFit } from '@/features/lovelace/presentation/lovelace-misc-fit.runtime';
import { FLOORPLAN_CSS } from '@/features/lovelace/presentation/lovelace-misc-floorplan-styles.constants';

type FloorplanConfig = CardConfig & {
  plan?: unknown;
  tint?: 'temperature' | 'occupancy' | 'none';
  min_temp?: number;
  max_temp?: number;
  show_labels?: boolean;
  show_values?: boolean;
  zoom?: boolean;
};

const SIDE_PAD = 24;
const MAX_BOX_H = 720;
const ZOOM_STEP = 1.5;
const MIN_SHRINK = 0.4;
const MARKER_MIN_PX = 24;
const TINY_PX = 200;
const SHORT_PX = 130;
const MARKER_MAX_PX = 34;
const VALUE_HALF_EXTRA_PX = 26;
const LABEL_CHAR_PX = 6.6;
const LABEL_PAD_PX = 16;
const LABEL_ONE_LINE_PX = 18;
const LABEL_TWO_LINES_PX = 32;
const IDLE_TINT = 'rgb(var(--ml-text-rgb) / .5)';

class DoshyFloorplan extends DoshyBase<FloorplanConfig> {
  static override spec = FLOORPLAN_SPEC;

  private plan!: Plan;
  private vt: ViewTransform = IDENTITY;
  private world: World = { w: 0, h: 0, scale: 0 };
  private box = { w: 0, h: 0 };
  private shrink = 1;
  private sizedAt = 0;
  private pinching = false;
  private readonly wired = new WeakSet<Element>();

  constructor() {
    super();
    this.shell.addEventListener('click', (e) => this.clicked(e));
  }

  protected override extraCss(): string {
    return FLOORPLAN_CSS;
  }

  protected override entityIds(): string[] {
    const p = this.plan;
    return [
      ...super.entityIds(),
      ...(p?.devices ?? []).map((d) => d.entity),
      ...(p?.rooms ?? []).flatMap((r) => [r.temperature, r.occupancy]),
    ].filter((x): x is string => typeof x === 'string');
  }

  protected override onConfig(cfg: FloorplanConfig): void {
    const { plan, errors } = parsePlan(cfg.plan);
    if (!plan || errors.length) throw new Error(errors.slice(0, 3).join(' '));
    this.plan = plan;
    this.vt = IDENTITY;
  }

  // ---- pan and zoom ----------------------------------------------------------------------------------------------------------------

  private apply(): void {
    const world = this.body.querySelector<HTMLElement>('.fp-world');
    if (!world) return;
    world.style.transform = `translate(${this.vt.x}px, ${this.vt.y}px) scale(${this.vt.k})`;
    world.style.setProperty('--k', String(this.vt.k));
    world.parentElement?.classList.toggle('zoomed', this.vt.k > 1.001);
  }

  /** Where the markers stand, for the labels to keep clear of. */
  private obstacles(): LabelObstacle[] {
    const half = this.box.w ? this.markerSize(this.box.w) / 2 : 0;
    return this.plan.devices.map((d) => ({
      x: d.x,
      y: d.y,
      halfW:
        half + (domainOf(d.entity) === 'sensor' && this.box.w >= TINY_PX ? VALUE_HALF_EXTRA_PX : 0),
      halfH: half,
    }));
  }

  /** The marker size in px for a plan box this wide. */
  private markerSize(boxW: number): number {
    return Math.round(Math.min(MARKER_MAX_PX, Math.max(MARKER_MIN_PX, boxW / 14)));
  }

  /** The room (px) to leave round the plan so a marker standing on the plan's edge is not cut by the box. */
  private edgePad(boxW: number, boxH: number, marker: number): number {
    const { plan } = this;
    const scale = fitWorld(plan.width, plan.height, boxW, boxH).scale;
    let pad = 0;
    for (const d of plan.devices) {
      const half =
        marker / 2 + (domainOf(d.entity) === 'sensor' && boxW >= TINY_PX ? VALUE_HALF_EXTRA_PX : 0);
      const x = Math.min(d.x, plan.width - d.x) * scale;
      const y = Math.min(d.y, plan.height - d.y) * scale;
      pad = Math.max(pad, marker / 2 - y, half - x);
    }
    return Math.ceil(Math.max(0, pad + 2));
  }

  private zoomBy(factor: number, px = this.box.w / 2, py = this.box.h / 2): void {
    this.vt = zoomAt(this.vt, factor, px, py, this.world, this.box.w, this.box.h);
    this.apply();
  }

  private clicked(e: Event): void {
    const btn = (e.target as Element | null)?.closest<HTMLElement>('[data-fp]');
    if (!btn) return;
    if (btn.dataset.fp === 'in') this.zoomBy(ZOOM_STEP);
    else if (btn.dataset.fp === 'out') this.zoomBy(1 / ZOOM_STEP);
    else {
      this.vt = IDENTITY;
      this.apply();
    }
  }

  protected override dragHandler(_id: string, el: HTMLElement): DragHandler | null {
    if (this.cfg.zoom === false || !el.closest('.fp-box')) return null;
    const box = el.closest<HTMLElement>('.fp-box');
    const start = { ...this.vt };
    return {
      start: () => box?.classList.add('dragging'),
      move: (dx, dy) => {
        if (this.pinching) return;
        this.vt = clampView(
          { k: start.k, x: start.x + dx, y: start.y + dy },
          this.world,
          this.box.w,
          this.box.h,
        );
        this.apply();
      },
      end: () => box?.classList.remove('dragging'),
    };
  }

  /** Listeners on the box, attached once per element: Ctrl and wheel zoom, and the two finger pinch. */
  private wire(box: HTMLElement): void {
    if (this.wired.has(box)) return;
    this.wired.add(box);
    box.addEventListener(
      'wheel',
      (e) => {
        if (this.cfg.zoom === false || !(e.ctrlKey || e.metaKey)) return;
        e.preventDefault();
        const r = box.getBoundingClientRect();
        this.zoomBy(Math.exp(-e.deltaY * 0.01), e.clientX - r.left, e.clientY - r.top);
      },
      { passive: false },
    );
    let last = 0;
    const gap = (t: TouchList): number =>
      Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
    box.addEventListener('touchstart', (e) => {
      if (e.touches.length === 2) {
        this.pinching = true;
        last = gap(e.touches);
      }
    });
    box.addEventListener(
      'touchmove',
      (e) => {
        if (!this.pinching || e.touches.length !== 2 || this.cfg.zoom === false) return;
        e.preventDefault();
        const d = gap(e.touches);
        const r = box.getBoundingClientRect();
        if (last > 0)
          this.zoomBy(
            d / last,
            (e.touches[0].clientX + e.touches[1].clientX) / 2 - r.left,
            (e.touches[0].clientY + e.touches[1].clientY) / 2 - r.top,
          );
        last = d;
      },
      { passive: false },
    );
    box.addEventListener('touchend', (e) => {
      if (e.touches.length < 2) this.pinching = false;
    });
  }

  // ---- drawing -------------------------------------------------------------------------------------------------------------------------

  private tint(ctx: CardContext, room: PlanRoom): string {
    const c = this.cfg;
    if (c.tint === 'none') return IDLE_TINT;
    if ((c.tint ?? 'temperature') === 'occupancy')
      return room.occupancy && isActive(ctx.st(room.occupancy)) ? 'var(--dc-accent)' : IDLE_TINT;
    const t = numberOf(ctx.st(room.temperature));
    return t === null ? IDLE_TINT : tempColor(t, c.min_temp ?? 16, c.max_temp ?? 28);
  }

  private roomPath(ctx: CardContext, room: PlanRoom): string {
    if (!ctx.visible('room', room.temperature)) return '';
    const own = styleToSvg(
      ctx.style('room', room.temperature ?? room.occupancy),
      room.color ? { stroke: colorValue(room.color) } : {},
    );
    const lit =
      (this.cfg.tint === 'occupancy' && room.occupancy && isActive(ctx.st(room.occupancy))) ||
      false;
    return `<path data-key="${esc(room.id)}" class="fp-room" d="${polygonPath(room.points)}" style="--fp-tint:${this.tint(ctx, room)};${lit ? 'fill-opacity:.4;' : ''}${esc(own)}"/>`;
  }

  private roomLabel(ctx: CardContext, room: PlanRoom, taken: LabelObstacle[]): string {
    const c = this.cfg;
    if (c.show_labels === false || !ctx.visible('room_label', room.temperature)) return '';
    const t = room.temperature ? valueParts(ctx.st(room.temperature), {}) : null;
    const value =
      c.show_values !== false && this.box.w >= TINY_PX && t?.numeric !== null && t
        ? `<small>${esc(t.value)}${esc(t.unit)}</small>`
        : '';
    const chars = Math.max(
      room.name.length,
      value ? (t?.value.length ?? 0) + (t?.unit.length ?? 0) : 0,
    );
    const size = {
      w: chars * LABEL_CHAR_PX + LABEL_PAD_PX,
      h: value ? LABEL_TWO_LINES_PX : LABEL_ONE_LINE_PX,
    };
    const p = clearLabel(labelPoint(room.points), size, taken, this.plan, this.world.scale);
    if (!p) return '';
    taken.push({ x: p.x, y: p.y, halfW: size.w / 2, halfH: size.h / 2 });
    return `<div data-key="l-${esc(room.id)}" ${ctx.at('room_label', 'fp-label', room.temperature, `left:${(p.x / this.plan.width) * 100}%;top:${(p.y / this.plan.height) * 100}%`)}>${esc(room.name)}${value}</div>`;
  }

  private device(ctx: CardContext, d: PlanDevice, i: number): string {
    if (!ctx.visible('device', d.entity)) return '';
    const st = ctx.st(d.entity);
    const gone = isGone(st);
    const domain = domainOf(d.entity);
    const open = isOpen(st);
    const on = !gone && (open || isActive(st));
    const sensor = domain === 'sensor' && !gone && numberOf(st) !== null;
    const color = d.color ? colorValue(d.color) : ctx.glow(d.entity);
    const v =
      sensor &&
      this.cfg.show_values !== false &&
      this.box.w >= TINY_PX &&
      ctx.visible('device_value', d.entity)
        ? valueParts(st, {})
        : null;
    const val = v
      ? `<span ${ctx.at('device_value', 'fp-val', d.entity)}>${esc(v.value)}${esc(v.unit)}</span>`
      : '';
    const name = d.name || ctx.name(d.entity);
    const tip = `${name}\n${ctx.stateText(d.entity)}`;
    const cls = `fp-dev${on && !sensor ? ' on' : ''}${open ? ' warn' : ''}${gone ? ' gone' : ''}`;
    const pos = `left:${(d.x / this.plan.width) * 100}%;top:${(d.y / this.plan.height) * 100}%;--d-c:${color}`;
    const pressed =
      domain === 'sensor' || domain === 'binary_sensor' ? '' : ` aria-pressed="${on}"`;
    return `<div data-key="d${i}" ${ctx.at('device', cls, d.entity, pos)} ${ctx.act('device', d.entity)}${pressed} aria-label="${esc(name)}" data-tip="${esc(tip)}">${ctx.icon('device_icon', d.entity, d.icon)}${val}</div>`;
  }

  protected override content(ctx: CardContext, view: View): string {
    const c = this.cfg;
    const { plan } = this;
    const w = view.width || 360;
    if (Math.abs(w - this.sizedAt) > 1) {
      this.sizedAt = w;
      this.shrink = 1;
    }
    const boxW = Math.max(120, (w - SIDE_PAD) * this.shrink);
    const boxH = Math.min(MAX_BOX_H, (boxW * plan.height) / plan.width);
    this.box = { w: boxW, h: boxH };
    const marker = this.markerSize(boxW);
    this.world = fitWorld(plan.width, plan.height, boxW, boxH, this.edgePad(boxW, boxH, marker));
    this.vt = clampView(this.vt, this.world, boxW, boxH);
    const ox = (boxW - this.world.w) / 2;
    const oy = (boxH - this.world.h) / 2;
    const title =
      c.name && ctx.visible('title')
        ? `<div ${ctx.at('title', 'fp-title dc-ellipsis')}>${ctx.text('title', c.name)}</div>`
        : '';
    const bg =
      plan.background && ctx.visible('background')
        ? `<img ${ctx.at('background', 'fp-bg')} alt="" src="${esc(plan.background)}">`
        : '';
    const rooms = plan.rooms.map((r) => this.roomPath(ctx, r)).join('');
    const taken = this.obstacles();
    const labels = plan.rooms.map((r) => this.roomLabel(ctx, r, taken)).join('');
    const devices = plan.devices.map((d, i) => this.device(ctx, d, i)).join('');
    const controls =
      c.zoom !== false && ctx.visible('controls')
        ? `<div ${ctx.at('controls', `fp-ctl${boxH < SHORT_PX ? ' row' : ''}`)}><button type="button" data-fp="in" aria-label="Zoom in">+</button><button type="button" data-fp="out" aria-label="Zoom out">&#8722;</button><button type="button" data-fp="reset" aria-label="Reset view">&#9678;</button></div>`
        : '';
    const world = `<div class="fp-world" style="left:${ox}px;top:${oy}px;width:${this.world.w}px;height:${this.world.h}px;transform:translate(${this.vt.x}px, ${this.vt.y}px) scale(${this.vt.k});--k:${this.vt.k}">${bg}<svg class="fp-svg" viewBox="0 0 ${plan.width} ${plan.height}" preserveAspectRatio="none" aria-hidden="true">${rooms}</svg>${labels}${devices}</div>`;
    return `${title}<div data-fit class="fp-box${this.vt.k > 1.001 ? ' zoomed' : ''}" style="width:${boxW}px;height:${boxH}px;--fp-s:${marker}px" ${ctx.act('plan')} role="group" aria-label="${esc(c.name || 'Floor plan')}">${world}${controls}</div>`;
  }

  protected override afterPaint(): void {
    const box = this.body.querySelector<HTMLElement>('.fp-box');
    if (box) this.wire(box);
    const next = shrinkToFit(this.body, this.shrink, MIN_SHRINK);
    if (next !== null) {
      this.shrink = next;
      this.requestPaint();
    }
  }
}

defineCard(DoshyFloorplan);
