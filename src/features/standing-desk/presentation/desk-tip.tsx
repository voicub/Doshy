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
import {
  deskPhase,
  deskSensorCfg,
  isDeskSensor,
  sensorTarget,
  type DeskPhase,
  type SensorCfg,
} from '@/features/standing-desk/domain/desk-sensor.utils';
import './desk-tip.css';

const READOUT_MS = 100; // how often the figure follows a moving desk

type Readout = { h: number; aim: number };

/** The height drawn now (m) and the one the desk heads for, following the desk while it moves. */
function useReadout(id: string, stored: number): Readout {
  const [r, setR] = useState<Readout>({ h: stored, aim: stored });
  useEffect(() => {
    const read = () => {
      const live = deskLiveOf(id);
      const h = live?.shown ?? stored;
      const aim = live?.target ?? h;
      setR((p) => (p.h === h && p.aim === aim ? p : { h, aim }));
    };
    read();
    const t = window.setInterval(read, READOUT_MS);
    return () => window.clearInterval(t);
  }, [id, stored]);
  return r;
}

const PHASE_TEXT: Record<DeskPhase, string> = {
  unavailable: 'Sensor unavailable, holding',
  rising: 'Rising',
  lowering: 'Lowering',
  standing: 'Standing',
  sitting: 'Sitting',
};

type ChipProps = {
  id: string;
  range: DeskRange;
  stored: number;
  open: boolean;
  real: string | null;
  /** The desk follows a contact sensor: it says what the desk is doing and has no Sit and Stand buttons (a sensor cannot move the real desk). */
  sensor: { cfg: SensorCfg; known: boolean } | null;
};

/** The chip itself: the height, and Sit and Stand buttons while the desk is hovered or tapped. Lives in the marker's own React root. */
function Chip({ id, range, stored, open, real, sensor }: ChipProps) {
  const { h, aim } = useReadout(id, stored);
  const p = deskPresets(range);
  const enter = useDeskUi((s) => s.enter);
  const leave = useDeskUi((s) => s.leave);
  const at = (v: number) => Math.abs(h - v) < 0.005;
  const phase = sensor ? deskPhase({ shown: h, aim, cfg: sensor.cfg, known: sensor.known }) : null;
  return (
    <div
      className="desk-chip"
      onPointerEnter={() => enter(id)}
      onPointerLeave={() => leave(id)}
      role="group"
      aria-label="Desk height"
    >
      <span className="desk-chip-h">{h.toFixed(2)} m</span>
      {phase && (
        <span className={`desk-chip-phase ${phase}`} role="status">
          {PHASE_TEXT[phase]}
        </span>
      )}
      {real && <span className="desk-chip-note">{real}</span>}
      {open && !sensor && (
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
 * real one keeps the height showing, from the entity, with the real desk's own name. A desk that follows a contact sensor says Standing, Sitting, Rising or Lowering instead.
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
  const cfg = isDeskSensor(item.entity) ? deskSensorCfg(item.params, range) : null;
  return (
    <Marker id={`${item.id}:desk`} kind="chip" position={[0, y, 0]} label="Desk height">
      <Chip
        id={item.id}
        range={range}
        stored={deskHeight(item.params, range)}
        open={open}
        real={real}
        sensor={cfg ? { cfg, known: sensorTarget(st, cfg) !== null } : null}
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
