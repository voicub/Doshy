import {
  artGradient,
  clockText,
  type MediaCaps,
  type PlayerPhase,
  type RepeatMode,
  type TrackInfo,
} from '@/features/lovelace/domain/lovelace-media-player.utils';
import type { CardContext } from '@/features/lovelace/domain/lovelace-context.utils';
import { clamp } from '@/features/lovelace/domain/lovelace-format.utils';
import { cx, esc } from '@/features/lovelace/domain/lovelace-html.utils';
import { colorValue, styleToCss } from '@/features/lovelace/domain/lovelace-style.utils';
import { iconOr, glyph } from '@/features/lovelace/presentation/media-icons.utils';

// The markup of doshy-media: pure functions from a model (what the player is doing) and the card context (styles, templates) to HTML. The card owns state and events.

export type MediaModel = {
  id: string;
  layout: 'full' | 'compact' | 'mini';
  wide: boolean;
  animated: boolean;
  phase: PlayerPhase;
  track: TrackInfo;
  caps: MediaCaps;
  art: string | null;
  position: number | null;
  fraction: number;
  volume: number | null;
  muted: boolean;
  shuffle: boolean;
  repeat: RepeatMode;
  sources: string[];
  source: string;
  modes: string[];
  mode: string;
  group: number;
  stateText: string;
};

type Cfg = Record<string, unknown>;
const on = (cfg: Cfg, key: string, def = true): boolean =>
  typeof cfg[key] === 'boolean' ? (cfg[key] as boolean) : def;

function button(
  ctx: CardContext,
  id: string,
  cmd: string,
  name: string,
  label: string,
  o: { pressed?: boolean; disabled?: boolean; cls?: string } = {},
): string {
  if (!ctx.visible(id)) return '';
  const attrs = [
    `data-cmd="${cmd}"`,
    `data-el="${id}"`,
    `aria-label="${esc(label)}"`,
    o.pressed !== undefined ? `aria-pressed="${o.pressed}"` : '',
    o.disabled ? 'disabled' : '',
  ]
    .filter(Boolean)
    .join(' ');
  return `<button type="button" ${ctx.at(id, cx('rb', `mp-${id}`, o.pressed && 'on', o.cls))} ${attrs}>${iconOr(name, ctx.style(id).icon)}</button>`;
}

export function artHtml(ctx: CardContext, m: MediaModel, seed: string): string {
  if (!ctx.visible('art')) return '';
  const grad = artGradient(seed);
  const inner = m.art
    ? `<img src="${esc(m.art)}" alt="" decoding="async">`
    : `<div class="mp-ph" style="background:${grad.css}">${glyph('note')}</div>`;
  return `<div ${ctx.at('art', 'mp-art')} ${ctx.act('art', m.id)}>${inner}</div>`;
}

export function backgroundHtml(
  ctx: CardContext,
  m: MediaModel,
  seed: string,
  enabled: boolean,
): string {
  if (!enabled || !ctx.visible('background')) return '';
  const s = ctx.style('background');
  const blur = clamp(typeof s.blur === 'number' ? s.blur : 38, 0, 80);
  const img =
    m.art && m.animated
      ? `<img src="${esc(m.art)}" alt="" style="filter:blur(${blur}px) saturate(1.3)">`
      : '';
  return `<div class="${cx('mp-bg', ctx.anim('background'))}" style="${esc(`${styleToCss({ ...s, blur: undefined })};--ph:${artGradient(seed).css}`)}" aria-hidden="true">${img}</div>`;
}

function progressHtml(
  ctx: CardContext,
  m: MediaModel,
  interactive: boolean,
  playing: boolean,
): string {
  const t = m.track;
  if (!ctx.visible('progress') || (t.duration === null && m.position === null)) return '';
  const p = ctx.style('progress');
  const h = ctx.style('handle');
  const th = clamp(typeof p.width === 'number' ? p.width : 5, 1, 24);
  const hs = clamp(typeof h.width === 'number' ? h.width : 14, 4, 40);
  const fc = p.color ? colorValue(p.color) : '';
  const vars = `--v:${m.fraction};--th:${th}px;--hs:${hs}px;${fc ? `--fc:${fc};` : ''}${h.color ? `--hc:${colorValue(h.color)};` : ''}`;
  const can = interactive && t.duration !== null;
  const now = clockText(m.position) || '0:00';
  const total = t.duration !== null ? clockText(t.duration) : '';
  const times = ctx.visible('time')
    ? `<div ${ctx.at('time', 'mp-times')}><span class="mp-now">${esc(now)}</span><span>${esc(total)}</span></div>`
    : '';
  const label = `Position ${now}${total ? ` of ${total}` : ''}`;
  return `<div class="mp-prog"><div class="${cx('sl', playing && 'tick')}" style="${esc(vars)}" data-slider="seek" data-dur="${t.duration ?? 0}" data-key="0.02" ${can ? '' : 'data-disabled="1"'} role="slider" tabindex="${can ? 0 : -1}" aria-label="Seek" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(m.fraction * 100)}" aria-valuetext="${esc(label)}" data-v="${m.fraction}"><div class="sl-track" style="${esc(ctx.css('progress'))}"><div class="sl-fill"></div></div>${ctx.visible('handle') && can ? `<div class="sl-handle" style="${esc(ctx.css('handle'))}"></div>` : ''}</div>${times}</div>`;
}

function transportHtml(ctx: CardContext, cfg: Cfg, m: MediaModel): string {
  const small = m.layout === 'mini';
  const playing = m.phase === 'playing';
  const showSecondary = m.layout === 'full';
  return [
    showSecondary && on(cfg, 'show_shuffle') && m.caps.shuffle
      ? button(ctx, 'shuffle', 'shuffle', 'shuffle', 'Shuffle', { pressed: m.shuffle })
      : '',
    !small && m.caps.previous
      ? button(ctx, 'previous', 'previous', 'previous', 'Previous track')
      : '',
    button(ctx, 'play', 'play', playing ? 'pause' : 'play', playing ? 'Pause' : 'Play', {
      cls: 'mp-play',
    }),
    !small && m.caps.next ? button(ctx, 'next', 'next', 'next', 'Next track') : '',
    showSecondary && on(cfg, 'show_repeat') && m.caps.repeat
      ? button(
          ctx,
          'repeat',
          'repeat',
          m.repeat === 'one' ? 'repeat-one' : 'repeat',
          `Repeat ${m.repeat}`,
          { pressed: m.repeat !== 'off' },
        )
      : '',
    small && m.caps.next ? button(ctx, 'next', 'next', 'next', 'Next track', { cls: 'mp-sm' }) : '',
  ].join('');
}

function volumeHtml(ctx: CardContext, cfg: Cfg, m: MediaModel): string {
  if (m.layout !== 'full' || !on(cfg, 'show_volume') || !ctx.visible('volume')) return '';
  const showMute = on(cfg, 'show_mute') && m.caps.mute;
  const v = m.volume;
  if (v === null && !showMute) return '';
  const p = ctx.style('volume');
  const th = clamp(typeof p.width === 'number' ? p.width : 5, 1, 24);
  const fc = p.color ? colorValue(p.color) : '';
  const can = m.caps.volumeSet && v !== null;
  const name = m.muted || v === 0 ? 'volume-off' : v !== null && v < 0.4 ? 'volume-low' : 'volume';
  const slider =
    v === null
      ? '<div class="sl" data-disabled="1"></div>'
      : `<div class="sl" style="--v:${v};--th:${th}px;${fc ? `--fc:${fc};` : ''}" data-slider="volume" data-key="0.02" data-v="${v}" ${can ? '' : 'data-disabled="1"'} role="slider" tabindex="${can ? 0 : -1}" aria-label="Volume" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(v * 100)}"><div class="sl-track" style="${esc(ctx.css('volume'))}"><div class="sl-fill"></div></div><div class="sl-handle"></div></div>`;
  const mute = showMute
    ? button(ctx, 'mute', 'mute', name, m.muted ? 'Unmute' : 'Mute', {
        pressed: m.muted,
        cls: 'mp-sm',
      })
    : `<span class="mp-sm">${glyph(name)}</span>`;
  return `<div class="mp-vol">${mute}${slider}<span class="mp-pct">${v === null ? '' : Math.round(v * 100)}</span></div>`;
}

function chipRow(
  ctx: CardContext,
  kind: 'source' | 'sound',
  list: string[],
  current: string,
): string {
  if (!list.length) return '';
  const base = ctx.css('chips');
  const act = `${base};${ctx.css('chip_active')}`;
  return list
    .map((name) => {
      const sel = name === current;
      return `<button type="button" data-key="${kind}:${esc(name)}" class="${cx('mp-chip', sel && 'on')}" style="${esc(sel ? act : base)}" data-cmd="${kind}" data-value="${esc(name)}" role="option" aria-selected="${sel}">${esc(name)}</button>`;
    })
    .join('');
}

function chipsHtml(ctx: CardContext, cfg: Cfg, m: MediaModel): string {
  if (
    m.layout !== 'full' ||
    !ctx.visible('chips') ||
    m.phase === 'off' ||
    m.phase === 'unavailable'
  )
    return '';
  const src =
    on(cfg, 'show_source') && m.caps.source ? chipRow(ctx, 'source', m.sources, m.source) : '';
  const snd =
    on(cfg, 'show_sound_mode', false) && m.caps.soundMode
      ? chipRow(ctx, 'sound', m.modes, m.mode)
      : '';
  const wrap = (label: string, body: string) =>
    body ? `<div class="mp-chips" role="listbox" aria-label="${label}">${body}</div>` : '';
  return wrap('Source', src) + wrap('Sound mode', snd);
}

export function mediaHtml(ctx: CardContext, cfg: Cfg, m: MediaModel): string {
  const t = m.track;
  const idle = m.phase !== 'playing' && m.phase !== 'paused' && !t.title;
  const seed = `${m.id}|${t.title}|${t.album}`;
  const idleText = ctx.text(
    'status',
    m.phase === 'off' ? 'Off' : m.phase === 'unavailable' ? 'Unavailable' : 'Nothing playing',
  );
  const title = idle
    ? `<div ${ctx.at('status', 'mp-status')}>${cfg.idle_text ? ctx.text('status', String(cfg.idle_text)) : idleText}</div>`
    : ctx.visible('title')
      ? `<div ${ctx.at('title', 'mp-title')} ${ctx.act('title', m.id)} title="${esc(t.title)}">${esc(t.title)}</div>`
      : '';
  const artist =
    !idle && t.artist && ctx.visible('artist')
      ? `<div ${ctx.at('artist', 'mp-artist')} ${ctx.act('artist', m.id)}>${esc(t.artist)}</div>`
      : '';
  const album =
    !idle && t.album && m.layout === 'full' && on(cfg, 'show_album') && ctx.visible('album')
      ? `<div ${ctx.at('album', 'mp-album')}>${esc(t.album)}</div>`
      : '';
  const txt = `<div class="mp-txt">${title}${artist}${album}</div>`;
  const bg = backgroundHtml(ctx, m, seed, on(cfg, 'show_background'));
  const art = artHtml(ctx, m, seed);
  const canPower =
    on(cfg, 'show_power') &&
    (m.phase === 'off' ? m.caps.turnOn : m.caps.turnOff) &&
    m.phase !== 'unavailable';
  const power = canPower
    ? button(ctx, 'power', 'power', 'power', m.phase === 'off' ? 'Turn on' : 'Turn off', {
        cls: 'mp-sm',
      })
    : '';
  const live = !idle && m.phase !== 'off';
  const ctl = live ? `<div class="mp-ctl">${transportHtml(ctx, cfg, m)}</div>` : '';
  const cls = cx(
    'mp',
    m.layout,
    m.wide && m.layout === 'full' && 'wide',
    m.phase === 'playing' && 'is-playing',
    m.phase === 'off' && 'is-off',
  );
  const progress =
    live && on(cfg, 'show_progress')
      ? progressHtml(ctx, m, m.caps.seek && m.layout === 'full', m.phase === 'playing')
      : '';
  if (m.layout === 'mini') {
    const hair =
      live && on(cfg, 'show_progress') && m.track.duration !== null
        ? `<div class="mp-hair" style="--v:${m.fraction}"><i></i></div>`
        : '';
    return `<div class="${cls}">${bg}<div class="mp-row">${art}${txt}${ctl || power}</div>${hair}</div>`;
  }
  if (m.layout === 'compact')
    return `<div class="${cls}">${bg}<div class="mp-row">${art}${txt}${ctl || power}</div>${progress}</div>`;
  const group =
    m.group && on(cfg, 'show_group') && ctx.visible('group')
      ? `<span ${ctx.at('group', 'mp-group')} ${ctx.act('group', m.id)} aria-label="${m.group} speakers grouped">${glyph('group')}${m.group}</span>`
      : '';
  const player = ctx.visible('player')
    ? `<span ${ctx.at('player', 'mp-player')}>${ctx.text('player', ctx.name(m.id), m.id)}${m.track.app && live ? ` · ${esc(m.track.app)}` : ''}</span>`
    : '<span class="mp-player"></span>';
  return `<div class="${cls}">${bg}<div class="mp-head">${player}${group}${power}</div><div class="mp-main">${art}<div class="mp-body">${txt}${progress}${ctl}</div></div>${live ? volumeHtml(ctx, cfg, m) : ''}${chipsHtml(ctx, cfg, m)}</div>`;
}
