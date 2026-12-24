import type { CardContext } from '@/features/lovelace/domain/lovelace-context.utils';
import { esc } from '@/features/lovelace/domain/lovelace-html.utils';
import {
  attentionWords,
  countRows,
  levelOf,
  readingColumns,
  rowLabel,
  summaryText,
  type ServiceCounts,
  type ServiceGroup,
  type ServiceLevel,
  type ServiceRow,
} from '@/features/lovelace/domain/lovelace-services-groups.utils';
import {
  KIND_ICON,
  READING_LABEL,
  rowElementId,
  type ReadingView,
  type ServiceReading,
} from '@/features/lovelace/domain/lovelace-services.utils';

// The markup of doshy-services for its four layouts, from the groups the pure model built. Every dynamic value goes through `esc` or the ctx helpers.

export type ServicesLayout = 'list' | 'grid' | 'compact' | 'table';
export type ServicesMarkup = {
  layout: ServicesLayout;
  title?: string;
  summary: boolean;
  /** fixed number of tile columns (grid), 0: as many as fit */ columns: number;
  /** card width in px */ width: number;
};

const NARROW_PX = 430;
const MIN_TILE_PX = 104;
const TIGHT_PX = 280;
const GRID_GAP = 10;
const BODY_PAD = 12;
const LEVEL_CLASS: Record<ServiceLevel, string> = {
  ok: 'st-running',
  warn: 'st-unavailable',
  alert: 'st-stopped',
};

const row = (ctx: CardContext, r: ServiceRow, classes: string): string =>
  `data-key="s${r.index}" ${ctx.act(rowElementId(r.index), r.entity)} aria-label="${esc(rowLabel(r))}" ${ctx.at('row', `${classes} st-${r.state.status}`, r.entity)}`;

const led = (ctx: CardContext, r: ServiceRow): string =>
  ctx.visible('led', r.entity)
    ? `<span ${ctx.at('led', 'sv-led', r.entity)} aria-hidden="true"></span>`
    : '';

function reading(
  ctx: CardContext,
  r: ServiceRow,
  k: ServiceReading,
  v: ReadingView,
  labelled = true,
): string {
  const id = r.entity;
  if (!ctx.visible('reading', id)) return '';
  const bar =
    v.pct !== null && ctx.visible('bar', id)
      ? `<span ${ctx.at('bar', 'sv-bar', id)}><i style="width:${v.pct}%"></i></span>`
      : '';
  const label = labelled ? `<span class="sv-rl">${READING_LABEL[k]}</span>` : '';
  return `<span ${ctx.at('reading', `sv-r lvl-${v.level}${v.gone ? ' gone' : ''}`, id)}>${label}<span class="sv-rv">${esc(v.text)}</span>${bar}</span>`;
}

/** The readings of a row; none at all when every sensor reports nothing (a stopped guest has no CPU to show). */
const readings = (ctx: CardContext, r: ServiceRow): string => {
  const own = (Object.keys(r.readings) as ServiceReading[]).flatMap((k) => {
    const v = r.readings[k];
    return v ? [{ k, v }] : [];
  });
  if (own.every((x) => x.v.gone)) return '';
  const parts = own.map((x) => reading(ctx, r, x.k, x.v)).join('');
  return parts ? `<span class="sv-read">${parts}</span>` : '';
};

const icon = (ctx: CardContext, r: ServiceRow): string =>
  ctx.icon('icon', r.entity, r.icon ?? KIND_ICON[r.kind]);

const name = (ctx: CardContext, r: ServiceRow): string =>
  ctx.visible('name', r.entity)
    ? `<span ${ctx.at('name', 'sv-name dc-ellipsis', r.entity)}>${ctx.text('name', r.name, r.entity)}</span>`
    : '';

function status(ctx: CardContext, r: ServiceRow): string {
  const id = r.entity;
  const word = ctx.visible('status', id)
    ? `<span ${ctx.at('status', 'sv-stw', id)}>${ctx.text('status', r.state.word, id)}</span>`
    : '';
  const upd =
    r.state.update && r.state.word !== 'Update available' && ctx.visible('update', id)
      ? `<span ${ctx.at('update', 'sv-upd', id)}><span class="dc-icon"><ha-icon icon="mdi:arrow-up-bold-circle-outline"></ha-icon></span>${ctx.text('update', 'Update available', id)}</span>`
      : '';
  return `<span class="sv-st">${led(ctx, r)}${word}${upd}</span>`;
}

const listRow = (ctx: CardContext, r: ServiceRow, narrow: boolean): string =>
  `<div ${row(ctx, r, `sv-row${narrow ? ' narrow' : ''}`)}>${icon(ctx, r)}<span class="sv-main">${name(ctx, r)}${status(ctx, r)}</span>${readings(ctx, r)}</div>`;

const tile = (ctx: CardContext, r: ServiceRow): string =>
  `<div ${row(ctx, r, 'sv-tile')}><span class="sv-top">${icon(ctx, r)}${name(ctx, r)}</span>${status(ctx, r)}${readings(ctx, r)}</div>`;

const dot = (ctx: CardContext, r: ServiceRow): string =>
  `<span data-key="s${r.index}" ${ctx.act(rowElementId(r.index), r.entity)} aria-label="${esc(rowLabel(r))}" data-tip="${esc(`${r.name}\n${r.state.word}`)}" ${ctx.at('row', `sv-dot st-${r.state.status}`, r.entity)}>${led(ctx, r) || '<span class="sv-led" aria-hidden="true"></span>'}</span>`;

/** The heading of a group: its icon, its name and how many of its services run. */
function groupHead(ctx: CardContext, g: ServiceGroup): string {
  if (!ctx.visible('group')) return '';
  const own = g.icon
    ? `<span class="dc-icon"><ha-icon icon="${esc(g.icon)}"></ha-icon></span>`
    : '';
  const label = g.name
    ? `<span ${ctx.at('group', 'sv-gn')}>${ctx.text('group', g.name)}</span>`
    : '';
  return `<div class="sv-gh">${own}${label}<span class="sv-gc">${esc(summaryText(g.counts))}</span></div>`;
}

const attn = (c: ServiceCounts): string =>
  attentionWords(c)
    .map((w) => `<span class="sv-attn ${w.tone}">${esc(w.text)}</span>`)
    .join(' ');

/** The title and the one line summary: `7 of 8 running`, with what needs attention in words. */
function head(ctx: CardContext, m: ServicesMarkup, c: ServiceCounts): string {
  const title =
    m.title && ctx.visible('title')
      ? `<span ${ctx.at('title', 'sv-title dc-ellipsis')}>${ctx.text('title', m.title)}</span>`
      : '';
  const sum =
    m.summary && ctx.visible('summary')
      ? `<span ${ctx.at('summary', 'sv-sum')}><span class="sv-led ${LEVEL_CLASS[levelOf(c)]}" aria-hidden="true"></span><span>${esc(summaryText(c))}</span> ${attn(c)}</span>`
      : '';
  return title || sum ? `<div class="sv-head">${title}${sum}</div>` : '';
}

function tableHtml(ctx: CardContext, groups: readonly ServiceGroup[]): string {
  const cols = readingColumns(groups);
  const span = 2 + cols.length;
  const cell = (r: ServiceRow, k: ServiceReading): string => {
    const v = r.readings[k];
    return `<td>${v ? reading(ctx, r, k, v, false) : ''}</td>`;
  };
  const body = groups
    .map((g) => {
      const gh =
        g.name || groups.length > 1
          ? `<tr class="sv-tg"><th colspan="${span}" scope="colgroup">${groupHead(ctx, g)}</th></tr>`
          : '';
      const rows = g.rows
        .map(
          (r) =>
            `<tr data-key="s${r.index}" data-act="${rowElementId(r.index)}" data-entity="${esc(r.entity)}" tabindex="0" ${ctx.at('row', `sv-tr st-${r.state.status}`, r.entity)}><td><div class="sv-tn">${icon(ctx, r)}${name(ctx, r)}</div></td><td>${status(ctx, r)}</td>${cols.map((k) => cell(r, k)).join('')}</tr>`,
        )
        .join('');
      return gh + rows;
    })
    .join('');
  const heads = cols.map((k) => `<th scope="col">${READING_LABEL[k]}</th>`).join('');
  return `<div class="sv-scroll" role="region" aria-label="Services table, scrolls sideways" tabindex="0"><table class="sv-t"><thead><tr><th scope="col">Service</th><th scope="col">Status</th>${heads}</tr></thead><tbody>${body}</tbody></table></div>`;
}

function groupBody(ctx: CardContext, g: ServiceGroup, m: ServicesMarkup): string {
  const narrow = m.width < NARROW_PX;
  if (m.layout === 'grid') {
    // a tile never gets narrower than MIN_TILE_PX: `columns` is a wish the width can lower
    const fit = Math.max(
      1,
      Math.floor((m.width - 2 * BODY_PAD + GRID_GAP) / (MIN_TILE_PX + GRID_GAP)),
    );
    const cols = Math.min(m.columns, fit);
    const fixed = cols > 0;
    return `<div class="sv-grid${fixed ? ' fixed' : ''}"${fixed ? ` style="--sv-cols:${cols}"` : ''}>${g.rows.map((r) => tile(ctx, r)).join('')}</div>`;
  }
  if (m.layout === 'compact')
    return `<div class="sv-dots">${g.rows.map((r) => dot(ctx, r)).join('')}</div>`;
  return `<div class="sv-rows">${g.rows.map((r) => listRow(ctx, r, narrow)).join('')}</div>`;
}

/** The whole card body for the groups. */
export function servicesHtml(
  ctx: CardContext,
  groups: readonly ServiceGroup[],
  m: ServicesMarkup,
): string {
  const all = countRows(groups.flatMap((g) => g.rows));
  const top = head(ctx, m, all);
  if (m.layout === 'table') return `${top}${tableHtml(ctx, groups)}`;
  const named = groups.length > 1 || groups.some((g) => g.name);
  const sections = groups
    .map(
      (g) =>
        `<section class="sv-g">${named ? groupHead(ctx, g) : ''}${groupBody(ctx, g, m)}</section>`,
    )
    .join('');
  return `${top}<div class="sv-body${m.width < TIGHT_PX ? ' tight' : ''}">${sections}</div>`;
}
