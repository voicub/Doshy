import { SCENES_SPEC } from '@/features/lovelace/domain/doshy-scenes.spec';
import { safeUrl } from '@/features/lovelace/domain/lovelace-actions.utils';
import type { CardContext } from '@/features/lovelace/domain/lovelace-context.utils';
import { isGone } from '@/features/lovelace/domain/lovelace-entity.utils';
import { cx, esc } from '@/features/lovelace/domain/lovelace-html.utils';
import { parseRows, type RowConfig } from '@/features/lovelace/domain/lovelace-home-rows.utils';
import {
  ACTIVE_MINUTES_DEFAULT,
  isActive,
  lastActivated,
  posterColors,
  posterHue,
  posterIcon,
  sinceText,
  sortScenes,
  type SceneSort,
} from '@/features/lovelace/domain/lovelace-home-scenes.utils';
import { colorValue } from '@/features/lovelace/domain/lovelace-style.utils';
import { haptic } from '@/features/lovelace/presentation/actions.runtime';
import { defineCard } from '@/features/lovelace/presentation/card-define.runtime';
import {
  DoshyBase,
  type CardConfig,
  type View,
} from '@/features/lovelace/presentation/doshy-base.element';
import { SCENES_CSS } from '@/features/lovelace/presentation/lovelace-home-scenes.constants';
import { runRowAction } from '@/features/lovelace/presentation/lovelace-home-row.runtime';

type Layout = 'carousel' | 'grid' | 'list' | 'chips';
type ScenesConfig = CardConfig & {
  entities?: unknown;
  layout?: Layout;
  sort?: SceneSort;
  columns?: number;
  poster_width?: number;
  poster_height?: number;
  show_names?: boolean;
  show_icons?: boolean;
  show_last?: boolean;
  active_minutes?: number;
  fade_edges?: boolean;
  haptic?: boolean;
};
type Gesture = 'tap_action' | 'hold_action' | 'double_tap_action';

const WRAP: Record<Layout, string> = {
  carousel: 'carousel',
  grid: 'pgrid',
  list: 'plist',
  chips: 'pchips',
};
const FADE_PX = 28;
const REFRESH_MS = 30_000;
const clampNum = (v: unknown, lo: number, hi: number, fallback: number): number =>
  typeof v === 'number' && Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : fallback;

class DoshyScenes extends DoshyBase<ScenesConfig> {
  static override spec = SCENES_SPEC;

  private ticking = false;
  private readonly scrolled = new WeakSet<HTMLElement>();

  protected override extraCss(): string {
    return SCENES_CSS;
  }

  protected override entityIds(): string[] {
    return [...super.entityIds(), ...parseRows(this.cfg.entities).map((r) => r.entity)];
  }

  protected override onConfig(): void {
    // "5 minutes ago" and the active glow age with the clock: repaint now and then (once, however often the config changes)
    if (this.ticking) return;
    this.ticking = true;
    this.every(REFRESH_MS);
  }

  /** A tap buzzes; a row of the config carries its own tap and hold action that beats the element and card level ones. */
  protected override fire(id: string, entity: string | undefined, kind: Gesture): void {
    if (kind === 'tap_action' && this.cfg.haptic !== false) haptic();
    const own =
      id === 'poster' && entity && kind !== 'double_tap_action'
        ? parseRows(this.cfg.entities).find((r) => r.entity === entity)?.[kind]
        : undefined;
    if (own && entity) runRowAction(this, this.hass, own, entity, kind === 'hold_action');
    else super.fire(id, entity, kind);
  }

  private poster(ctx: CardContext, row: RowConfig, now: number): string {
    const c = this.cfg;
    const id = row.entity;
    const st = ctx.st(id);
    const name = row.name ?? ctx.name(id);
    const active = isActive(st, now, clampNum(c.active_minutes, 0, 1440, ACTIVE_MINUTES_DEFAULT));
    const gone = isGone(st) && st?.state !== 'unknown';
    const pc = posterColors(posterHue(name));
    const own = row.color ? colorValue(row.color) : '';
    const vars = own
      ? `--pa:${own};--pb:color-mix(in srgb, ${own} 55%, #000);--pg:${own}`
      : `--pa:${pc.from};--pb:${pc.to};--pg:${pc.glow}`;
    const url = safeUrl(row.picture ?? ctx.style('poster', id).picture);
    const img = url
      ? `<img class="p-img" src="${esc(url)}" alt="" loading="lazy" draggable="false">`
      : '';
    const icon =
      c.show_icons !== false && ctx.visible('icon', id)
        ? `<span class="p-ic">${ctx.icon('icon', id, row.icon ?? posterIcon(id))}</span>`
        : '';
    const label =
      c.show_names !== false && ctx.visible('name', id)
        ? `<span ${ctx.at('name', 'p-name', id)}>${ctx.text('name', name, id)}</span>`
        : '';
    const at = lastActivated(st);
    const last =
      c.show_last === true && at !== null && ctx.visible('last', id)
        ? `<span ${ctx.at('last', 'p-last', id)}>${ctx.text('last', sinceText(at, now, ctx.env.locale), id)}</span>`
        : '';
    const badge = ctx.visible('badge', id)
      ? `<span ${ctx.at('badge', 'p-badge', id)}>${ctx.icon('badge', id, 'mdi:check')}</span>`
      : '';
    const text = label || last ? `<span class="p-text">${label}${last}</span>` : '';
    return `<div ${ctx.at('poster', cx('p', active && 'on', gone && 'gone'), id, vars)} ${ctx.act('poster', id)} aria-label="${esc(name)}${active ? ', active' : ''}" data-key="${esc(id)}">${img}${img ? '<span class="p-shade"></span>' : ''}${icon}${text}${badge}</div>`;
  }

  protected override content(ctx: CardContext): string {
    const c = this.cfg;
    const rows = sortScenes(parseRows(c.entities), ctx.states, c.sort);
    if (!rows.length) return '<div class="dc-empty">No scenes yet. Add some in the editor.</div>';
    const layout: Layout =
      (['carousel', 'grid', 'list', 'chips'] as const).find((l) => l === c.layout) ?? 'carousel';
    const now = Date.now();
    const title = c.name ? ctx.text('title', c.name) : '';
    const icon = c.icon ? ctx.icon('title') : '';
    const head =
      (title || icon) && ctx.visible('title')
        ? `<div class="dc-head">${icon}<div ${ctx.at('title', 'dc-title')}>${title}</div></div>`
        : '';
    const size = `--pw:${clampNum(c.poster_width, 90, 260, 140)}px;--ph:${clampNum(c.poster_height, 64, 240, 104)}px;--cols:${Math.round(clampNum(c.columns, 2, 6, 2))}`;
    return `<div class="scenes">${head}<div class="${WRAP[layout]}" style="${size}" ${layout === 'carousel' ? `data-fade="${c.fade_edges !== false}"` : ''}>${rows.map((r) => this.poster(ctx, r, now)).join('')}</div></div>`;
  }

  /** The carousel fades at the edges that still have something to scroll to; the scroll listener is attached once per carousel. */
  protected override afterPaint(_ctx: CardContext, _view: View): void {
    const el = this.body.querySelector<HTMLElement>('.carousel');
    if (!el) return;
    const fade = (): void => {
      const on = el.dataset.fade === 'true';
      el.style.setProperty('--fl', on && el.scrollLeft > 4 ? `${FADE_PX}px` : '0px');
      el.style.setProperty(
        '--fr',
        on && el.scrollLeft + el.clientWidth < el.scrollWidth - 4 ? `${FADE_PX}px` : '0px',
      );
    };
    if (!this.scrolled.has(el)) {
      this.scrolled.add(el);
      el.addEventListener('scroll', fade, { passive: true });
    }
    fade();
  }
}

defineCard(DoshyScenes);
