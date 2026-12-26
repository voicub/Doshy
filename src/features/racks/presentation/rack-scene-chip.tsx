'use client';
import { DoorOpenIcon, LightbulbFilamentIcon } from '@phosphor-icons/react';
import { useRef } from 'react';
import { rgbCss, type RGB } from '@/features/devices/domain/light.utils';
import { DEVICE_EVENT } from '@/features/devices/domain/service-actions.utils';
import { useStore } from '@/features/plans/application/plans.store';
import type { Item } from '@/features/plans/domain/plan.model';
import { useRackChip } from '@/features/racks/application/use-rack-chip';
import { useRackEditable } from '@/features/racks/application/use-rack-edit';
import { useRackUi } from '@/features/racks/application/rack-ui.store';
import type { LightKind } from '@/features/racks/domain/rack-light.utils';
import { Marker } from '@/features/scene3d/presentation/declutter-marker';
import './rack-scene-chip.css';

/** A press this long opens the device card (brightness, colour) instead of switching. */
const HOLD_MS = 500;

type RingProps = { entity: string; state: LightKind; rgb: RGB; label: string };

/** The bulb ring: a tap switches the light, a long press, a right click or Shift and a click opens its device card (brightness, colour). */
function LightRing({ entity, state, rgb, label }: RingProps) {
  const editable = useRackEditable();
  const timer = useRef<number>(0);
  const held = useRef(false);
  const on = state === 'on';
  const open = (x: number, y: number) =>
    window.dispatchEvent(new CustomEvent(DEVICE_EVENT, { detail: { entity, x, y } }));
  const stop = () => window.clearTimeout(timer.current);
  return (
    <button
      type="button"
      className={`ring rk-ring ${on ? 'on' : ''}`}
      style={{ ['--lc' as string]: rgbCss(rgb), ['--lc-soft' as string]: rgbCss(rgb, 0.45) }}
      title={`${label}. Tap to switch, hold for colour and brightness`}
      aria-label={label}
      aria-pressed={on}
      disabled={!editable}
      onClick={(e) => {
        e.stopPropagation();
        if (held.current) held.current = false;
        else if (e.shiftKey) open(e.clientX, e.clientY);
        else void useStore.getState().toggle(entity);
      }}
      onContextMenu={(e) => {
        e.preventDefault();
        e.stopPropagation();
        open(e.clientX, e.clientY);
      }}
      onPointerDown={(e) => {
        e.stopPropagation(); // the scene under the ring must not start its own long press on whatever stands behind it
        held.current = false;
        stop();
        const [x, y] = [e.clientX, e.clientY];
        timer.current = window.setTimeout(() => {
          held.current = true;
          open(x, y);
        }, HOLD_MS);
      }}
      onPointerUp={stop}
      onPointerLeave={stop}
      onPointerCancel={stop}
    >
      <LightbulbFilamentIcon size={16} weight={on ? 'fill' : 'regular'} aria-hidden />
    </button>
  );
}

/**
 * The controls of a rack in the Live view, so the strip light is one tap away without opening the rack: a bulb ring (tap switches it through the guarded optimistic device
 * path), a plain note when the light does not answer, and a badge while a door contact says a door is open. Floating labels managed by the declutter layer (culled off
 * screen, nothing per frame); nothing while the rack panel is open (it has the same controls) or in an editing view.
 */
export default function RackSceneChip({ rack, y }: { rack: Item; y: number }) {
  const live = useStore((s) => s.view === 'live');
  const open = useRackUi((s) => s.open === rack.id && !s.pinned); // an embedded rack view has no Rack panel, so the chip stays
  const chip = useRackChip(rack);
  if (!live || open || !chip) return null;
  const { light } = chip;
  return (
    <>
      {light && (
        <Marker
          id={`${rack.id}:light`}
          kind={light.state === 'unavailable' ? 'badge' : 'ring'}
          position={[0, y, 0]}
          label={chip.label}
        >
          {light.state === 'unavailable' ? (
            <div className="badge" title={chip.label}>
              <LightbulbFilamentIcon size={14} aria-hidden /> Rack light not answering
            </div>
          ) : (
            <LightRing {...light} label={chip.label} />
          )}
        </Marker>
      )}
      {chip.open.length > 0 && (
        <Marker id={`${rack.id}:door`} kind="badge" position={[0, y, 0]} label={chip.label} alert>
          <div className="badge" title={chip.label}>
            <DoorOpenIcon size={14} aria-hidden />{' '}
            {chip.open.length > 1 ? 'Doors open' : `${chip.open[0]} open`}
          </div>
        </Marker>
      )}
    </>
  );
}
