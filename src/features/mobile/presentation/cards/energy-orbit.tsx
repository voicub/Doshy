'use client';
import type { CSSProperties } from 'react';
import { formatPower } from '@/features/energy/domain/flows.utils';
import { orbitLayout } from '@/features/mobile/domain/mobile-energy-orbit.utils';
import {
  nodeText,
  type EnergyModel,
  type EnergyNode,
  type Layout,
} from '@/features/mobile/domain/mobile-energy.utils';
import type { MotionLevel } from '@/features/mobile/domain/mobile-motion.utils';
import { Tween } from '@/features/mobile/presentation/reveal';
import { Arc, Edge, HomeNode, iconOf, pos } from './energy-flow-diagram';

const ORB = 56;

/** One orb: the source's ring and glyph, and its live watts and name under (or over) it. */
function Orb({
  n,
  l,
  selected,
  onOpen,
}: {
  n: EnergyNode;
  l: Layout;
  selected: boolean;
  onOpen?: (n: EnergyNode) => void;
}) {
  const Glyph = iconOf(n);
  const at = l.slots[n.id as keyof Layout['slots']];
  const body = (
    <>
      <Arc r={24} size={ORB} fill={n.ring} />
      <span className="mef-ico" aria-hidden>
        <Glyph size={22} weight="duotone" />
      </span>
      <span className="mef-lab mef-orb-lab" data-at={at.label}>
        <b>{n.ok ? <Tween value={n.watts} format={formatPower} /> : 'n/a'}</b>
        <small>
          {n.label}
          {n.level !== undefined && ` ${n.level}%`}
        </small>
      </span>
    </>
  );
  const props = {
    className: 'mef-node mef-orb',
    style: {
      ...pos(l, at.x, at.y),
      '--fc': n.color,
      width: `${(ORB / l.w) * 100}%`,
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

/** The Orbit look: the home as a glowing core, the sources as orbs around it, joined by arcs whose dashes run in the direction of the power (at the full tier). */
export default function EnergyOrbit({
  model,
  level,
  summary,
  selected,
  onOpen,
}: {
  model: EnergyModel;
  level: MotionLevel;
  summary: string;
  selected: string | null;
  onOpen?: (n: EnergyNode) => void;
}) {
  const sources = model.nodes.filter((n) => n.id !== 'home');
  const l = orbitLayout(sources.map((n) => n.id as keyof Layout['slots']));
  const home = model.nodes.find((n) => n.id === 'home');
  const ownSources = sources.some((n) => n.id === 'solar' || n.id === 'battery');
  return (
    <div
      className="mef-dia mef-orbit"
      style={{ aspectRatio: `${l.w} / ${l.h}`, '--vw': l.w } as CSSProperties}
      role="group"
      aria-label={summary}
    >
      <svg className="mef-svg" viewBox={`0 0 ${l.w} ${l.h}`} aria-hidden>
        <circle className="mef-orbit-ring" cx={l.centre.x} cy={l.centre.y} r={l.radius} />
        {model.edges.map((e) => (
          <Edge key={e.id} e={e} l={l} level={level} />
        ))}
      </svg>
      {sources.map((n) => (
        <Orb key={n.id} n={n} l={l} selected={selected === n.id} onOpen={onOpen} />
      ))}
      {home && <HomeNode n={home} l={l} sufficiency={ownSources ? model.sufficiency : undefined} />}
    </div>
  );
}
