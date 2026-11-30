import { lightColor } from '@/features/lovelace/domain/look.adapter';
import type { CardContext } from '@/features/lovelace/domain/lovelace-context.utils';
import { isOn, stateColor } from '@/features/lovelace/domain/lovelace-entity.utils';
import type { HassEntity } from '@/features/lovelace/domain/lovelace-hass.model';
import {
  canDim,
  glowLevel,
  pctOf,
  readableInk,
} from '@/features/lovelace/domain/lovelace-home-light.utils';
import type { RowConfig } from '@/features/lovelace/domain/lovelace-home-rows.utils';
import { colorValue } from '@/features/lovelace/domain/lovelace-style.utils';

// One light as an orb, from a row of the config and the states: what the Lights and Room cards draw. The model is numbers and colours, the parts are markup.

export type OrbModel = {
  row: RowConfig;
  id: string;
  st: HassEntity | undefined;
  on: boolean;
  gone: boolean;
  pct: number | null;
  lvl: number;
  dim: boolean;
  name: string;
  color: string;
  ink: string;
};

/** `pendingPct`: the brightness just set by a drag, shown until Home Assistant reports it (so the orb does not jump back for a moment). */
export function orbModel(ctx: CardContext, row: RowConfig, pendingPct?: number): OrbModel {
  const id = row.entity;
  const st = ctx.st(id);
  const gone = !st || st.state === 'unavailable';
  const on = isOn(st);
  const sc = stateColor(st);
  const picked = row.color ?? ctx.style('orb', id).color;
  const color = (picked ? colorValue(picked, sc) : '') || sc || 'var(--dc-accent)';
  const own = !picked && on && st && st.entity_id.startsWith('light.');
  const pct = on ? (pendingPct ?? pctOf(st)) : null;
  return {
    row,
    id,
    st,
    on,
    gone,
    pct,
    lvl: glowLevel(on, pct),
    dim: canDim(st),
    name: row.name ?? ctx.name(id),
    color,
    ink: own ? readableInk(lightColor(st)) : '#ffffff',
  };
}

/** The custom properties of an orb's item, as the `extra` of `ctx.at`. */
export const orbVars = (m: OrbModel, delayS = 0): string =>
  `--orb-c:${m.color};--lvl:${m.lvl};--pct:${m.pct ?? (m.on ? 100 : 0)};--ink:${m.ink};--d:${delayS}s`;

/** `72%`, `On`, `Off` or `Unavailable`. */
export const orbLevelText = (m: OrbModel): string =>
  m.gone ? 'Unavailable' : !m.on ? 'Off' : m.pct !== null ? `${m.pct}%` : 'On';

/** The text a screen reader says for an orb: `Living Room, on, 90 percent`. */
export const orbAria = (m: OrbModel): string =>
  `${m.name}, ${m.gone ? 'unavailable' : m.on ? 'on' : 'off'}${m.on && m.pct !== null ? `, ${m.pct} percent` : ''}`;

/** The orb itself: glow halo, brightness ring, the sphere with its icon. */
export function orbParts(ctx: CardContext, m: OrbModel, ring: boolean): string {
  const id = m.id;
  const halo = ctx.visible('glow', id) ? `<span ${ctx.at('glow', 'orb-halo', id)}></span>` : '';
  const rs = ctx.style('ring', id);
  const ringVars = [
    typeof rs.width === 'number' ? `--ring-w:${Math.max(1, Math.min(12, rs.width))}px` : '',
    rs.color ? `--ring-c:${colorValue(rs.color, stateColor(m.st))}` : '',
  ]
    .filter(Boolean)
    .join(';');
  const ringHtml =
    ring && m.dim && ctx.visible('ring', id)
      ? `<span ${ctx.at('ring', 'orb-ring', id, ringVars)}></span>`
      : '';
  return `<span class="orb">${halo}${ringHtml}<span ${ctx.at('orb', 'orb-core', id)}>${ctx.icon('icon', id, m.row.icon)}</span></span>`;
}
