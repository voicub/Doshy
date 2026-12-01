'use client';
import type { ThreeEvent } from '@react-three/fiber';
import { useEffect, useState } from 'react';
import type { Def } from '@/features/catalog/domain/catalog.utils';
import { domainOf, type HAState } from '@/features/devices/domain/ha-state.model';
import type { Item } from '@/features/plans/domain/plan.model';
import { Marker } from '@/features/scene3d/presentation/declutter-marker';
import { moveDesk } from '@/features/standing-desk/application/desk-command.service';
import { deskLiveOf } from '@/features/standing-desk/application/desk-live.runtime';
import { useDeskUi } from '@/features/standing-desk/application/desk-ui.store';
import {
  deskHeight,
  deskPresets,
  deskRange,
  type DeskRange,
} from '@/features/standing-desk/domain/desk-height.utils';
import './desk-tip.css';

const READOUT_MS = 100; // how often the figure follows a moving desk

/** The height drawn now, in metres to the centimetre, following the desk while it moves. */
function useShownHeight(id: string, stored: number): number {
  const [h, setH] = useState(stored);
  useEffect(() => {
    const read = () => setH(deskLiveOf(id)?.shown ?? stored);
    read();
    const t = window.setInterval(read, READOUT_MS);
    return () => window.clearInterval(t);
  }, [id, stored]);
  return h;
}

type ChipProps = {
  id: string;
  range: DeskRange;
  stored: number;
  open: boolean;
  real: string | null;
};

/** The chip itself: the height, and Sit and Stand buttons while the desk is hovered or tapped. Lives in the marker's own React root. */
function Chip({ id, range, stored, open, real }: ChipProps) {
  const h = useShownHeight(id, stored);
  const p = deskPresets(range);
  const enter = useDeskUi((s) => s.enter);
  const leave = useDeskUi((s) => s.leave);
  const at = (v: number) => Math.abs(h - v) < 0.005;
  return (
    <div
      className="desk-chip"
      onPointerEnter={() => enter(id)}
      onPointerLeave={() => leave(id)}
      role="group"
      aria-label="Desk height"
    >
      <span className="desk-chip-h">{h.toFixed(2)} m</span>
      {real && <span className="desk-chip-note">{real}</span>}
      {open && (
        <>
          <button
            type="button"
            className="desk-chip-btn"
            aria-pressed={at(p.sit)}
            onClick={() => void moveDesk(id, p.sit)}
          >
            Sit
          </button>
          <button
            type="button"
            className="desk-chip-btn"
            aria-pressed={at(p.stand)}
            onClick={() => void moveDesk(id, p.stand)}
          >
            Stand
          </button>
        </>
      )}
    </div>
  );
}

/**
 * The tip of a height adjustable desk in the Live view: its height and Sit and Stand while the pointer is over it (or after a tap on a touch screen); a desk linked to a
 * real one keeps the height showing, from the entity, with the real desk's own name.
 */
export default function DeskTip({
  item,
  def,
  st,
  y,
}: {
  item: Item;
  def: Def;
  st: HAState | undefined;
  /** Where the chip floats above the piece (metres, in the piece's group). */
  y: number;
}) {
  const open = useDeskUi((s) => s.open === item.id);
  const range = deskRange(def);
  if (!range || (!open && !item.entity)) return null;
  const real = item.entity ? (st?.attributes.friendly_name ?? domainOf(item.entity)) : null;
  return (
    <Marker id={`${item.id}:desk`} kind="chip" position={[0, y, 0]} label="Desk height">
      <Chip
        id={item.id}
        range={range}
        stored={deskHeight(item.params, range)}
        open={open}
        real={real}
      />
    </Marker>
  );
}

type Handlers = {
  onClick?: (e: ThreeEvent<MouseEvent>) => void;
  onPointerOver?: () => void;
  onPointerOut?: () => void;
};

/** The piece's pointer handlers with the tip added: hover opens it (a mouse), a tap toggles it (a finger), whatever the piece did before still happens. */
export function deskPointer<P extends Handlers>(id: string, base: P): P {
  return {
    ...base,
    onPointerOver: () => {
      base.onPointerOver?.();
      useDeskUi.getState().enter(id);
    },
    onPointerOut: () => {
      base.onPointerOut?.();
      useDeskUi.getState().leave(id);
    },
    onClick: (e) => {
      base.onClick?.(e);
      e.stopPropagation();
      useDeskUi.getState().toggle(id);
    },
  };
}
