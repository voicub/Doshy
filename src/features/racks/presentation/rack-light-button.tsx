'use client';
import { LightbulbFilamentIcon } from '@phosphor-icons/react';
import { useRef, type CSSProperties } from 'react';
import { DEVICE_EVENT } from '@/features/devices/domain/service-actions.utils';
import { useStore } from '@/features/plans/application/plans.store';
import type { Item } from '@/features/plans/domain/plan.model';
import { useRackEditable } from '@/features/racks/application/use-rack-edit';
import { useRackLight } from '@/features/racks/application/use-rack-light';
import { stripColor } from '@/features/racks/domain/rack-light.utils';

/** A press this long opens the device card (brightness, colour) instead of switching. */
const HOLD_MS = 500;

const WORD = { on: 'on', off: 'off', unavailable: 'not answering' } as const;

/**
 * The rack's LED strip in the panel header: a lamp button with a ring in the light's own colour (dashed grey when it does not answer, plain when off). A tap switches it through
 * the guarded optimistic device path; a long press (or a right click) opens the light's device card, the same controls the device cards have. Nothing when no entity is linked.
 */
export default function RackLightButton({ rack }: { rack: Item }) {
  const entity = rack.rack?.light?.entity;
  const editable = useRackEditable();
  const reading = useRackLight(entity);
  const timer = useRef<number>(0);
  const held = useRef(false);
  if (!entity) return null;
  const { rgb } = stripColor(reading, rack.rack?.light?.color);
  const open = () => window.dispatchEvent(new CustomEvent(DEVICE_EVENT, { detail: { entity } }));
  const stop = () => window.clearTimeout(timer.current);
  return (
    <button
      type="button"
      className={`icon-btn rk-light-btn is-${reading.state}`}
      style={{ '--rk-light': `rgb(${rgb[0]} ${rgb[1]} ${rgb[2]})` } as CSSProperties}
      aria-label={`Rack light, ${WORD[reading.state]}`}
      aria-pressed={reading.state === 'on'}
      title="Tap to switch, hold for colour and brightness"
      disabled={!editable}
      onPointerDown={() => {
        held.current = false;
        stop();
        timer.current = window.setTimeout(() => {
          held.current = true;
          open();
        }, HOLD_MS);
      }}
      onPointerUp={stop}
      onPointerLeave={stop}
      onPointerCancel={stop}
      onContextMenu={(e) => {
        e.preventDefault();
        open();
      }}
      onClick={(e) => {
        if (held.current) held.current = false;
        else if (e.shiftKey)
          open(); // keyboard: Shift and Enter
        else void useStore.getState().toggle(entity);
      }}
    >
      <LightbulbFilamentIcon
        size={18}
        weight={reading.state === 'on' ? 'fill' : 'regular'}
        aria-hidden
      />
    </button>
  );
}
