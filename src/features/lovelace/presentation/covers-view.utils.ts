import type { CardContext } from '@/features/lovelace/domain/lovelace-context.utils';
import { cx, esc } from '@/features/lovelace/domain/lovelace-html.utils';
import { clamp } from '@/features/lovelace/domain/lovelace-format.utils';
import {
  groupSummary,
  poseText,
  summaryLine,
  type CoverCaps,
  type CoverKind,
  type CoverPose,
  type DragAxis,
} from '@/features/lovelace/domain/lovelace-media-covers.utils';
import { colorValue } from '@/features/lovelace/domain/lovelace-style.utils';
import { coverSvg, FABRIC } from '@/features/lovelace/presentation/covers-art.utils';
import { iconOr } from '@/features/lovelace/presentation/media-icons.utils';

// The markup of doshy-covers: pure functions from the covers (already read from Home Assistant) and the card context to HTML. The card owns events and the drag.

export type CoverRow = {
  id: string;
  name: string;
  kind: CoverKind;
  invert: boolean;
  caps: CoverCaps;
  pose: CoverPose;
  /** 0..1 as shown (an unsent drag value wins while Home Assistant catches up) */ open: number;
  /** 0..1 or null */ tilt: number | null;
  axis: DragAxis;
};
export type CoversModel = { rows: CoverRow[]; layout: 'cards' | 'list' | 'compact' };
type Cfg = Record<string, unknown>;
const on = (cfg: Cfg, key: string): boolean => cfg[key] !== false;

function button(
  ctx: CardContext,
  id: 'btn_open' | 'btn_stop' | 'btn_close',
  cmd: string,
  glyphName: string,
  label: string,
  entity: string,
  pressed: boolean,
): string {
  if (!ctx.visible(id, entity)) return '';
  return `<button type="button" ${ctx.at(id, cx('rb', pressed && 'on'), entity)} data-cmd="${cmd}" data-el="${id}" data-entity="${esc(entity)}" aria-label="${esc(`${label} ${entity}`)}" aria-pressed="${pressed}">${iconOr(glyphName, ctx.style(id, entity).icon)}</button>`;
}

function artHtml(ctx: CardContext, r: CoverRow, interactive: boolean, openPct: number): string {
  if (!ctx.visible('graphic', r.id)) return '';
  const shade = ctx.style('shade', r.id);
  const sky = ctx.style('sky', r.id);
  const frame = ctx.style('frame', r.id);
  const vars = [
    `--cv-fabric:${shade.color ? colorValue(shade.color) : FABRIC[r.kind]}`,
    sky.color ? `--cv-sky:${colorValue(sky.color)}` : '',
    frame.color ? `--cv-frame:${colorValue(frame.color)}` : '',
    typeof frame.width === 'number' ? `--cv-frame-w:${clamp(frame.width, 0, 8)}` : '',
    typeof shade.fill === 'number' ? `--cv-fill:${clamp(shade.fill, 0, 1)}` : '',
  ]
    .filter(Boolean)
    .join(';');
  const vertical = r.axis === 'vertical';
  const hit = interactive
    ? `<div class="cv-hit" data-slider="pos" data-entity="${esc(r.id)}" data-vertical="${vertical ? 1 : 0}" data-invert="${vertical || r.kind === 'gate' ? 1 : 0}" data-key="0.05" data-v="${r.open}" style="--v:${r.open}" role="slider" tabindex="0" aria-label="${esc(`${r.name} position`)}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${openPct}"></div>`
    : '';
  return `<div ${ctx.at('graphic', cx('cv-art', r.pose.motion, r.pose.motion && 'moving'), r.id, vars)} ${interactive ? '' : ctx.act('graphic', r.id)}>${coverSvg(r.kind, r.open, r.tilt)}${hit}</div>`;
}

function slideHtml(ctx: CardContext, r: CoverRow): string {
  if (!r.caps.position || !ctx.visible('slider', r.id)) return '';
  const p = ctx.style('slider', r.id);
  const h = ctx.style('handle', r.id);
  const th = clamp(typeof p.width === 'number' ? p.width : 5, 1, 20);
  const hs = clamp(typeof h.width === 'number' ? h.width : 14, 4, 36);
  const vars = `--v:${r.open};--th:${th}px;--hs:${hs}px;${p.color ? `--fc:${colorValue(p.color)};` : ''}${h.color ? `--hc:${colorValue(h.color)};` : ''}`;
  return `<div class="sl cv-slide" style="${esc(vars)}" data-slider="pos" data-entity="${esc(r.id)}" data-key="0.05" data-v="${r.open}" role="slider" tabindex="0" aria-label="${esc(`${r.name} position`)}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(r.open * 100)}"><div class="sl-track" style="${esc(ctx.css('slider', r.id))}"><div class="sl-fill"></div></div>${ctx.visible('handle', r.id) ? `<div class="sl-handle" style="${esc(ctx.css('handle', r.id))}"></div>` : ''}</div>`;
}

function tiltHtml(ctx: CardContext, cfg: Cfg, r: CoverRow): string {
  if (!on(cfg, 'show_tilt') || !r.caps.tilt || r.tilt === null || !ctx.visible('tilt', r.id))
    return '';
  const t = ctx.style('tilt', r.id);
  const vars = `--v:${r.tilt};--th:4px;--hs:12px;${t.color ? `--fc:${colorValue(t.color)};` : ''}`;
  return `<div class="cv-tilt"><span>Tilt</span><div class="sl" style="${esc(vars)}" data-slider="tilt" data-entity="${esc(r.id)}" data-key="0.05" data-v="${r.tilt}" role="slider" tabindex="0" aria-label="${esc(`${r.name} tilt`)}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(r.tilt * 100)}"><div class="sl-track" style="${esc(ctx.css('tilt', r.id))}"><div class="sl-fill"></div></div><div class="sl-handle"></div></div></div>`;
}

function buttonsHtml(
  ctx: CardContext,
  cfg: Cfg,
  r: CoverRow,
  layout: CoversModel['layout'],
): string {
  if (!on(cfg, 'show_buttons')) return '';
  const p = r.pose;
  const open = r.caps.open
    ? button(
        ctx,
        'btn_open',
        'open',
        'open',
        'Open',
        r.id,
        p.state === 'open' || p.state === 'opening',
      )
    : '';
  const stop =
    r.caps.stop && layout !== 'compact'
      ? button(ctx, 'btn_stop', 'stop', 'stop', 'Stop', r.id, false)
      : '';
  const close = r.caps.close
    ? button(
        ctx,
        'btn_close',
        'close',
        'close',
        'Close',
        r.id,
        p.state === 'closed' || p.state === 'closing',
      )
    : '';
  return open || stop || close ? `<div class="cv-btns">${open}${stop}${close}</div>` : '';
}

function itemHtml(ctx: CardContext, cfg: Cfg, r: CoverRow, layout: CoversModel['layout']): string {
  const name =
    on(cfg, 'show_name') && ctx.visible('name', r.id)
      ? `<div ${ctx.at('name', 'cv-name', r.id)} ${ctx.act('name', r.id)}>${ctx.text('name', r.name, r.id)}</div>`
      : '';
  const state =
    on(cfg, 'show_state') && ctx.visible('state', r.id)
      ? `<div ${ctx.at('state', 'cv-state', r.id)}>${ctx.text('state', poseText({ ...r.pose, open: r.pose.exact ? r.open * 100 : r.pose.open }), r.id)}</div>`
      : '';
  const meta = name || state ? `<div class="cv-meta">${name}${state}</div>` : '';
  const interactive = layout === 'cards' && r.caps.position && r.pose.state !== 'unavailable';
  const art = artHtml(ctx, r, interactive, Math.round(r.open * 100));
  const buttons = buttonsHtml(ctx, cfg, r, layout);
  const tilt = tiltHtml(ctx, cfg, r);
  const attrs = `data-key="${esc(r.id)}" data-cover="${esc(r.id)}" data-kind="${r.kind}" data-tilt="${r.tilt ?? ''}" data-invert="${r.invert ? 1 : 0}"`;
  if (layout === 'cards')
    return `<div class="cv-item" ${attrs}>${art}${meta}${buttons}${tilt}</div>`;
  const slide = slideHtml(ctx, r);
  if (layout === 'compact')
    return `<div class="cv-item" ${attrs}>${art}${meta}${slide}${buttons}</div>`;
  return `<div class="cv-item" ${attrs}>${art}<div class="cv-col">${meta}<div class="cv-slide-row">${slide}</div>${tilt}</div>${buttons}</div>`;
}

function groupHtml(ctx: CardContext, cfg: Cfg, m: CoversModel): string {
  if (!on(cfg, 'show_group') || m.rows.length < 2 || !ctx.visible('group')) return '';
  const line = summaryLine(groupSummary(m.rows.map((r) => r.pose)));
  const b = (cmd: string, glyphName: string, label: string, show: boolean) =>
    show && ctx.visible('group_btn')
      ? `<button type="button" ${ctx.at('group_btn', 'rb')} data-cmd="${cmd}" data-el="group_btn" aria-label="${label}">${iconOr(glyphName, ctx.style('group_btn').icon)}</button>`
      : '';
  const any = (f: (r: CoverRow) => boolean) => m.rows.some(f);
  return `<div ${ctx.at('group', 'cv-group')}><span class="cv-group-txt">${esc(line)}</span>${b(
    'all-open',
    'open',
    'Open all',
    any((r) => r.caps.open),
  )}${b(
    'all-stop',
    'stop',
    'Stop all',
    any((r) => r.caps.stop),
  )}${b(
    'all-close',
    'close',
    'Close all',
    any((r) => r.caps.close),
  )}</div>`;
}

export function coversHtml(ctx: CardContext, cfg: Cfg, m: CoversModel): string {
  return `<div class="cv ${m.layout}"><div class="cv-items">${m.rows.map((r) => itemHtml(ctx, cfg, r, m.layout)).join('')}</div>${groupHtml(ctx, cfg, m)}</div>`;
}
