import type { CardContext } from '@/features/lovelace/domain/lovelace-context.utils';
import { cx, esc } from '@/features/lovelace/domain/lovelace-html.utils';
import { artGradient, safeImageUrl } from '@/features/lovelace/domain/lovelace-media-player.utils';
import {
  agoText,
  batteryColor,
  distanceText,
  initialsOf,
  RING_COLORS,
  summaryText,
  type LengthUnit,
  type Person,
  type RingKind,
} from '@/features/lovelace/domain/lovelace-media-people.utils';
import { colorValue, styleToSvg } from '@/features/lovelace/domain/lovelace-style.utils';
import { glyph } from '@/features/lovelace/presentation/media-icons.utils';

// The markup of doshy-people: pure functions from the people (already read from Home Assistant) and the card context to HTML. The card owns events.

export type PeopleModel = {
  people: Person[];
  layout: 'row' | 'grid' | 'list' | 'stack';
  unit: LengthUnit;
  locale?: string;
  failed: ReadonlySet<string>;
};
type Cfg = Record<string, unknown>;
const on = (cfg: Cfg, key: string): boolean => cfg[key] !== false;

const COLOR_KEYS: Record<RingKind, string> = {
  home: 'color_home',
  away: 'color_away',
  zone: 'color_zone',
  driving: 'color_driving',
  unknown: 'color_unknown',
};

/** The ring colour of a person: their own option, else the card's colour for the status, else the default. */
export function ringColor(cfg: Cfg, p: Person): string {
  const own = p.override.color ? colorValue(p.override.color) : '';
  const set = cfg[COLOR_KEYS[p.kind]];
  return own || (typeof set === 'string' && set ? colorValue(set) : '') || RING_COLORS[p.kind];
}

function avatarHtml(ctx: CardContext, cfg: Cfg, m: PeopleModel, p: Person): string {
  if (!ctx.visible('avatar', p.id)) return '';
  const pic = safeImageUrl(p.picture);
  const showPic = pic && !m.failed.has(pic);
  const grad = artGradient(p.name);
  const inner = showPic
    ? `<img src="${esc(pic)}" alt="" decoding="async">`
    : `<span ${ctx.at('initials', '', p.id)}>${esc(initialsOf(p.name))}</span>`;
  const ring = ctx.visible('ring', p.id)
    ? `<svg class="pp-ringsvg" viewBox="0 0 100 100" aria-hidden="true"><circle class="${cx('pp-ring', `k-${p.kind}`, ctx.anim('ring', p.id))}" cx="50" cy="50" r="46" style="${esc(styleToSvg(ctx.style('ring', p.id), { stroke: ringColor(cfg, p) }))}"/></svg>`
    : '';
  const bat =
    p.battery && on(cfg, 'show_battery') && !p.override.hide_battery && ctx.visible('battery', p.id)
      ? `<span ${ctx.at('battery', 'pp-bat', p.id, `--bc:${batteryColor(p.battery.pct)}`)}>${p.battery.charging ? '+' : ''}${p.battery.pct}%</span>`
      : '';
  const car =
    p.kind === 'driving'
      ? `<span class="pp-car" style="--dc-c:${ringColor(cfg, p)}" title="Driving">${glyph('car')}</span>`
      : '';
  const bg = showPic ? '' : `background:${grad.css};`;
  return `<div ${ctx.at('avatar', 'pp-av', p.id)} ${ctx.act('avatar', p.id)} aria-label="${esc(`${p.name}: ${p.zone}`)}">${ring}<div class="${cx('pp-pic', (p.kind === 'unknown' || p.kind === 'away') && 'off')}" style="${bg}">${inner}</div>${bat}${car}</div>`;
}

function textHtml(ctx: CardContext, cfg: Cfg, m: PeopleModel, p: Person): string {
  const name =
    on(cfg, 'show_name') && ctx.visible('name', p.id)
      ? `<div ${ctx.at('name', 'pp-name', p.id)} ${ctx.act('name', p.id)}>${ctx.text('name', p.name, p.id)}</div>`
      : '';
  const zone =
    on(cfg, 'show_status') && !p.override.hide_zone && ctx.visible('status', p.id)
      ? `<div ${ctx.at('status', 'pp-status', p.id)}>${esc(p.kind === 'driving' ? 'Driving' : p.zone)}</div>`
      : '';
  const dist =
    p.km !== null &&
    on(cfg, 'show_distance') &&
    !p.override.hide_distance &&
    ctx.visible('distance', p.id)
      ? `<div ${ctx.at('distance', 'pp-dist', p.id)} title="Distance from home">${esc(distanceText(p.km, m.unit, m.locale))}${m.layout === 'row' || m.layout === 'stack' ? '' : ' from home'}</div>`
      : '';
  const seen =
    p.since !== null &&
    on(cfg, 'show_last_seen') &&
    (m.layout === 'list' || m.layout === 'grid') &&
    ctx.visible('last_seen', p.id)
      ? `<div ${ctx.at('last_seen', 'pp-seen', p.id)}>${esc(p.kind === 'unknown' ? 'Last known' : 'For')} ${esc(agoText(p.since))}</div>`
      : '';
  return name || zone || dist || seen
    ? `<div class="pp-text">${name}${zone}${dist}${seen}</div>`
    : '';
}

export function peopleHtml(ctx: CardContext, cfg: Cfg, m: PeopleModel): string {
  const size =
    typeof cfg.avatar_size === 'number'
      ? `--pp-size:${Math.max(24, Math.min(160, cfg.avatar_size))}px`
      : '';
  const items = m.people
    .map(
      (p) =>
        `<div class="pp-item" data-key="${esc(p.id)}">${avatarHtml(ctx, cfg, m, p)}${m.layout === 'stack' ? '' : textHtml(ctx, cfg, m, p)}</div>`,
    )
    .join('');
  const summary =
    m.layout === 'stack' && ctx.visible('summary')
      ? `<div ${ctx.at('summary', 'pp-summary')}>${ctx.text('summary', summaryText(m.people))}</div>`
      : '';
  return `<div class="${cx('pp', m.layout)}" style="${size}"><div class="pp-items">${items}</div>${summary}</div>`;
}
