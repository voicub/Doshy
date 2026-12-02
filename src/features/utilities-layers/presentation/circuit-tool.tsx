'use client';
import { useState } from 'react';
import { CATALOG } from '@/features/catalog/domain/catalog.utils';
import { useStore } from '@/features/plans/application/plans.store';
import { levelIdOf } from '@/features/plans/domain/levels.utils';
import type { Pt } from '@/features/plans/domain/plan.model';
import type { LayerProps } from '@/features/plan-editor/domain/plan-layer.model';
import { Catcher } from '@/features/plan-editor/presentation/plan-tool-marks';
import { useLayerPointer } from '@/features/plan-editor/application/use-layer-pointer';
import { useInfraUi } from '@/features/utilities-layers/application/infra-ui.store';
import {
  assign,
  assignRegion,
  feedOf,
  circuitsOf,
  colorOf,
  isPowered,
  PANEL_KIND,
  unassign,
} from '@/features/utilities-layers/domain/circuits.utils';

const TAP = 0.15; // metres: a drag shorter than this is a tap

/** The Circuits tool of the plan editor: tap an item or an empty floor to put it on (or take it off) the chosen circuit, drag a rectangle to take everything in it. One gesture, one undo step. */
export default function CircuitTool({ plan, activeLevel, vb, px, touch }: LayerProps) {
  const chosen = useInfraUi((s) => s.circuit);
  const [from, setFrom] = useState<Pt | null>(null);
  const [to, setTo] = useState<Pt | null>(null);
  const reach = Math.max(0.12, (touch > 1 ? 24 : 12) * px);
  const circuits = circuitsOf(plan);
  const index = (id: string | undefined) => circuits.findIndex((c) => c.id === id);
  const onLevel = plan.items.filter((i) => levelIdOf(plan, i) === activeLevel);

  const tap = (p: Pt) => {
    const id = useInfraUi.getState().circuit;
    if (!id) return;
    const st = useStore.getState().plan;
    const hit = st.items
      .filter((i) => i.kind !== PANEL_KIND && levelIdOf(st, i) === activeLevel)
      .map((i) => ({ i, d: Math.hypot(i.x - p.x, i.y - p.y) }))
      .filter(({ i, d }) => d <= Math.max(reach, Math.max(i.w, i.d) / 2))
      .sort((a, b) => a.d - b.d)[0]?.i;
    if (hit) {
      const mine = circuitsOf(st).some((c) => c.id === id && c.items?.includes(hit.id));
      useStore
        .getState()
        .editPlan((q) =>
          mine ? unassign(q, { items: [hit.id] }) : assign(q, id, { items: [hit.id] }),
        );
      return;
    }
    const room = st.rooms.find(
      (r) =>
        levelIdOf(st, r) === activeLevel &&
        p.x >= r.x &&
        p.x <= r.x + r.w &&
        p.y >= r.y &&
        p.y <= r.y + r.h,
    );
    if (room) {
      const mine = circuits.find((c) => c.id === id)?.rooms?.includes(room.id);
      useStore
        .getState()
        .editPlan((q) =>
          mine ? unassign(q, { rooms: [room.id] }) : assign(q, id, { rooms: [room.id] }),
        );
    }
  };

  const handlers = useLayerPointer({
    defer: false,
    press: (p) => {
      setFrom(p);
      setTo(p);
    },
    drag: (p) => setTo(p),
    release: (p) => {
      const a = from;
      setFrom(null);
      setTo(null);
      const id = useInfraUi.getState().circuit;
      if (!a || !id) return;
      if (Math.hypot(p.x - a.x, p.y - a.y) < TAP) return tap(p);
      useStore
        .getState()
        .editPlan((q) => assignRegion(q, id, activeLevel, { x0: a.x, y0: a.y, x1: p.x, y1: p.y }));
    },
    cancel: () => {
      setFrom(null);
      setTo(null);
    },
  });

  return (
    <>
      <g pointerEvents="none" aria-label="Circuits">
        {plan.rooms
          .filter((r) => levelIdOf(plan, r) === activeLevel)
          .map((r) => {
            const c = circuits.find((x) => x.rooms?.includes(r.id));
            return c ? (
              <rect
                key={r.id}
                x={r.x}
                y={r.y}
                width={r.w}
                height={r.h}
                fill="none"
                stroke={colorOf(c, index(c.id))}
                strokeWidth={3 * px}
                strokeDasharray={`${8 * px} ${5 * px}`}
                opacity={c.id === chosen ? 1 : 0.55}
              />
            ) : null;
          })}
        {onLevel.map((i) => {
          const f = i.kind === PANEL_KIND ? undefined : feedOf(plan, i);
          const r = Math.max(0.12, Math.max(i.w, i.d) / 2 + 0.05);
          if (i.kind === PANEL_KIND)
            return (
              <rect
                key={i.id}
                x={i.x - 0.15}
                y={i.y - 0.15}
                width={0.3}
                height={0.3}
                fill="none"
                stroke="currentColor"
                strokeWidth={2 * px}
              >
                <title>Consumer unit</title>
              </rect>
            );
          if (!f && !isPowered(i)) return null;
          return (
            <circle
              key={i.id}
              cx={i.x}
              cy={i.y}
              r={r}
              fill="none"
              stroke={f ? colorOf(f.circuit, index(f.circuit.id)) : 'currentColor'}
              strokeWidth={(f ? 3 : 2) * px}
              strokeDasharray={f ? undefined : `${4 * px} ${4 * px}`}
              opacity={!f || f.circuit.id === chosen ? 1 : 0.5}
            >
              <title>{`${CATALOG[i.kind]?.label ?? i.kind}${f ? `: ${f.circuit.name}` : ': no circuit yet'}`}</title>
            </circle>
          );
        })}
        {from && to && (
          <rect
            x={Math.min(from.x, to.x)}
            y={Math.min(from.y, to.y)}
            width={Math.abs(to.x - from.x)}
            height={Math.abs(to.y - from.y)}
            fill="rgb(var(--accent-rgb) / 0.12)"
            stroke="var(--accent)"
            strokeWidth={2 * px}
            strokeDasharray={`${6 * px} ${4 * px}`}
          />
        )}
      </g>
      <Catcher vb={vb} handlers={handlers} />
    </>
  );
}
