'use client';
import {
  BatteryChargingIcon,
  BatteryFullIcon,
  BatteryLowIcon,
  BatteryMediumIcon,
  CarSimpleIcon,
  HouseLineIcon,
  PlugsConnectedIcon,
  SunIcon,
  type Icon,
} from '@phosphor-icons/react';
import { useId, type CSSProperties } from 'react';
import { formatPower } from '@/features/energy/domain/flows.utils';
import {
  edgeLook,
  layoutOf,
  nodeText,
  pathOfEdge,
  type EnergyEdge,
  type EnergyModel,
  type EnergyNode,
  type Layout,
} from '@/features/mobile/domain/mobile-energy.utils';
import type { MotionLevel } from '@/features/mobile/domain/mobile-motion.utils';
import { Tween } from '@/features/mobile/presentation/reveal';

const RING = 24;
const HOME_RING = 43;

/** The battery glyph follows the charge and shows the plug while it charges. */
export function iconOf(n: EnergyNode): Icon {
  if (n.id === 'solar') return SunIcon;
  if (n.id === 'grid') return PlugsConnectedIcon;
  if (n.id === 'ev') return CarSimpleIcon;
  if (n.id === 'home') return HouseLineIcon;
  if (n.words.startsWith('charging')) return BatteryChargingIcon;
  const level = n.ring ?? 0.5;
  return level < 0.2 ? BatteryLowIcon : level < 0.6 ? BatteryMediumIcon : BatteryFullIcon;
}

export const pos = (l: Layout, x: number, y: number): CSSProperties => ({
  left: `${(x / l.w) * 100}%`,
  top: `${(y / l.h) * 100}%`,
});

/** A ring `r` units wide that fills to `fill` (0..1); the arc starts at the top. pathLength 100 keeps the dash maths in percent. */
export function Arc({
  r,
  size,
  fill,
  className,
}: {
  r: number;
  size: number;
  fill: number | undefined;
  className?: string;
}) {
  const c = size / 2;
  return (
    <svg className={`mef-ring ${className ?? ''}`} viewBox={`0 0 ${size} ${size}`} aria-hidden>
      <circle className="mef-track" cx={c} cy={c} r={r} />
      {fill !== undefined && fill > 0 && (
        <circle
          className="mef-arc"
          cx={c}
          cy={c}
          r={r}
          pathLength={100}
          strokeDasharray={`${Math.min(1, fill) * 100} 100`}
          transform={`rotate(-90 ${c} ${c})`}
        />
      )}
    </svg>
  );
}

/** A line from a source to its target; at calm and full it is a gradient (the data colour toward the accent along the way) with a soft glow (CSS). */
export function Edge({ e, l, level }: { e: EnergyEdge; l: Layout; level: MotionLevel }) {
  const look = edgeLook(e.watts);
  const p = pathOfEdge(e, l);
  const gid = `mefg${useId().replace(/:/g, '')}`;
  const a = e.from === 'home' ? l.centre : l.slots[e.from];
  const b = e.to === 'home' ? l.centre : l.slots[e.to];
  const paint = level === 'off' ? undefined : ({ stroke: `url(#${gid})` } as CSSProperties);
  const dots = { '--period': look.dot + look.gap, '--dur': `${look.dur}s` } as CSSProperties;
  const dash = `${look.dot} ${look.gap}`;
  return (
    <g
      className="mef-edge"
      style={{ '--fc': e.color } as CSSProperties}
      data-active={e.active ? '1' : undefined}
    >
      {paint && (
        <defs>
          <linearGradient
            id={gid}
            gradientUnits="userSpaceOnUse"
            x1={a.x}
            y1={a.y}
            x2={b.x}
            y2={b.y}
          >
            <stop offset="0" style={{ stopColor: 'var(--fx)' }} />
            <stop
              offset="1"
              style={{ stopColor: 'color-mix(in srgb, var(--fx) 45%, var(--accent))' }}
            />
          </linearGradient>
        </defs>
      )}
      <path
        className="mef-base"
        d={p.d}
        strokeWidth={e.active ? look.width * 0.55 : look.width}
        opacity={e.active ? 0.3 : look.alpha}
        style={paint}
      />
      {e.active && level === 'full' && (
        <path
          className="mef-dots mef-halo"
          d={p.d}
          strokeWidth={look.width * 2.6}
          strokeDasharray={dash}
          style={{ ...dots, ...paint }}
        />
      )}
      {e.active && (
        <path
          className="mef-dots"
          d={p.d}
          strokeWidth={look.width}
          strokeDasharray={dash}
          opacity={look.alpha}
          style={{ ...dots, ...paint }}
        />
      )}
      {e.active && (
        <path
          className="mef-arrow"
          d="M-5.5 -4.5L4.5 0L-5.5 4.5Z"
          transform={`translate(${p.mid.x} ${p.mid.y}) rotate(${p.angle})`}
        />
      )}
    </g>
  );
}

export type NodeProps = {
  n: EnergyNode;
  l: Layout;
  label: 'above' | 'below';
  selected: boolean;
  onOpen?: (n: EnergyNode) => void;
};

function SourceNode({ n, l, label, selected, onOpen }: NodeProps) {
  const Glyph = iconOf(n);
  const at = l.slots[n.id as keyof Layout['slots']];
  const body = (
    <>
      <Arc r={RING} size={56} fill={n.ring} />
      <span className="mef-ico" aria-hidden>
        <Glyph size={20} weight="duotone" />
      </span>
      <span className="mef-val">
        {n.ok ? <Tween value={n.watts} format={formatPower} /> : 'n/a'}
      </span>
      <span className="mef-lab" data-at={label}>
        <b>
          {n.label}
          {n.level !== undefined && ` ${n.level}%`}
        </b>
        <small>{n.words}</small>
      </span>
    </>
  );
  const props = {
    className: 'mef-node',
    style: {
      ...pos(l, at.x, at.y),
      '--fc': n.color,
      width: `${(56 / l.w) * 100}%`,
    } as CSSProperties,
    'data-live': n.ok && n.watts >= 15 ? '1' : undefined,
    'data-ok': n.ok ? '1' : undefined,
  };
  return onOpen && n.entity ? (
    <button
      type="button"
      {...props}
      aria-pressed={selected}
      aria-label={`${nodeText(n)}. Show history`}
      onClick={() => onOpen(n)}
    >
      {body}
    </button>
  ) : (
    <div {...props} role="group" aria-label={nodeText(n)}>
      {body}
    </div>
  );
}

/** The middle: what the house uses, ringed by how much of it did not come from the grid. */
export function HomeNode({
  n,
  l,
  sufficiency,
}: {
  n: EnergyNode;
  l: Layout;
  sufficiency?: number;
}) {
  return (
    <div
      className="mef-home"
      style={
        {
          ...pos(l, l.centre.x, l.centre.y),
          width: `${((l.centreR * 2) / l.w) * 100}%`,
          '--fc': n.color,
        } as CSSProperties
      }
      role="group"
      aria-label={`Home: ${n.value}${sufficiency === undefined ? '' : `, ${sufficiency} percent self-sufficient`}`}
    >
      <Arc r={HOME_RING} size={92} fill={n.ring} className="mef-home-ring" />
      <span className="mef-hval">
        {n.ok ? <Tween value={n.watts} format={formatPower} /> : 'n/a'}
      </span>
      <span className="mef-hlab">using now</span>
      {sufficiency !== undefined && (
        <span className="mef-suf">
          <Tween value={sufficiency} format={(v) => `${Math.round(v)}%`} /> own
        </span>
      )}
    </div>
  );
}

type Props = {
  model: EnergyModel;
  wide: boolean;
  level: MotionLevel;
  summary: string;
  selected: string | null;
  onOpen?: (n: EnergyNode) => void;
};

/** The flow diagram: a curved line per source (dots run along it, as many and as fast as the power; still arrows when nothing may move) and a node for each. */
export default function EnergyFlowDiagram({
  model,
  wide,
  level,
  summary,
  selected,
  onOpen,
}: Props) {
  const ownSources = model.nodes.some((n) => n.id === 'solar' || n.id === 'battery'); // "0% own" is no news for a home that only has the grid
  const l = layoutOf(wide, !ownSources);
  const home = model.nodes.find((n) => n.id === 'home');
  return (
    <div
      className="mef-dia"
      style={{ aspectRatio: `${l.w} / ${l.h}`, '--vw': l.w } as CSSProperties}
      role="group"
      aria-label={summary}
    >
      <svg className="mef-svg" viewBox={`0 0 ${l.w} ${l.h}`} aria-hidden>
        {model.edges.map((e) => (
          <Edge key={e.id} e={e} l={l} level={level} />
        ))}
      </svg>
      {model.nodes
        .filter((n) => n.id !== 'home')
        .map((n) => (
          <SourceNode
            key={n.id}
            n={n}
            l={l}
            label={l.slots[n.id as keyof Layout['slots']].label}
            selected={selected === n.id}
            onOpen={onOpen}
          />
        ))}
      {home && <HomeNode n={home} l={l} sufficiency={ownSources ? model.sufficiency : undefined} />}
    </div>
  );
}
