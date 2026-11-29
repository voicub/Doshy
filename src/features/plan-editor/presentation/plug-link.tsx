'use client';
import { PlugsConnectedIcon } from '@phosphor-icons/react';
import { useMemo, useState } from 'react';
import { CATALOG } from '@/features/catalog/domain/catalog.utils';
import {
  FAMILY_HINTS,
  familyOf,
  powerSensorFor,
  runStatus,
  suggestPlugs,
  suggestRunAbove,
  thresholdsFor,
  toWatts,
} from '@/features/devices/domain/running.utils';
import type { HAState } from '@/features/devices/domain/ha-state.model';
import { useStore } from '@/features/plans/application/plans.store';
import type { Item } from '@/features/plans/domain/plan.model';
import { useRecentWatts } from '@/features/devices/application/use-item-live';
import EntityPicker from '@/features/devices/presentation/entity-picker';
import { withParams } from '@/features/plan-editor/domain/item-params.utils';
import MonoLabel from '@/core/components/ui/mono-label';
import './plug-link.css';
import { fmt, Chosen, PowerSection } from './plug-power';

const SKIP_WORDS = ['small', 'white', 'with', 'low', 'table', 'slim', 'wall', 'black'];

const text = (v: unknown) => (typeof v === 'string' && v ? v : undefined);
/** The plug: the chosen one, or the plugs whose names look right, or a search. */
function PlugPicker({
  plugId,
  suggestions,
  states,
  onChoose,
}: {
  plugId: string | undefined;
  suggestions: { plug: string; power?: string }[];
  states: Record<string, HAState>;
  onChoose: (plug?: string) => void;
}) {
  if (plugId) return <Chosen id={plugId} label="plug" onClear={() => onChoose(undefined)} />;
  return (
    <>
      {!!suggestions.length && (
        <div className="pl-suggest" role="list" aria-label="Plugs that look right">
          {suggestions.map((c) => (
            <button
              key={c.plug}
              type="button"
              role="listitem"
              className="preset pl-pick"
              onClick={() => onChoose(c.plug)}
            >
              <span>{states[c.plug]?.attributes.friendly_name ?? c.plug}</span>
              {c.power && (
                <small>
                  {fmt(
                    toWatts(
                      states[c.power]?.state ?? '',
                      states[c.power]?.attributes.unit_of_measurement,
                    ),
                  )}
                </small>
              )}
            </button>
          ))}
        </div>
      )}
      {!suggestions.length && (
        <small className="field-note">No plug found by name. Search for it below.</small>
      )}
      <EntityPicker
        label="Plug (switch)"
        value={undefined}
        onChange={onChoose}
        domains={['switch']}
      />
    </>
  );
}

/**
 * "Make it smart with a plug": a basic washer, kettle or TV on a smart plug. The plug's switch and power sensor are stored in item.params
 * (plugEntity, powerEntity, runAbove); the scene decides "running" from the watts (src/features/devices/domain/running.utils.ts). Nothing here ever calls a service: it only reads.
 */
export default function PlugLink({ item, roomName }: { item: Item; roomName?: string }) {
  const states = useStore((s) => s.states);
  const patch = useStore((s) => s.patch);
  const def = CATALOG[item.kind];
  const family = familyOf(`${item.kind} ${def?.label ?? ''}`);
  const plugId = text(item.params?.plugEntity);
  const powerId = text(item.params?.powerEntity);
  const runAbove = typeof item.params?.runAbove === 'number' ? item.params.runAbove : undefined;
  const [open, setOpen] = useState(false);
  const buf = useRecentWatts(powerId);

  const setParams = (next: Record<string, string | number | undefined>, entity?: string) => {
    patch('item', item.id, {
      params: withParams(item.params, next),
      ...(entity ? { entity } : {}),
    });
  };
  const choosePlug = (plug?: string) => {
    if (!plug)
      return setParams({ plugEntity: undefined, powerEntity: undefined, runAbove: undefined });
    setParams(
      { plugEntity: plug, powerEntity: powerSensorFor(plug, states) },
      item.entity ? undefined : plug,
    );
  };

  const hints = useMemo(() => {
    const words = (s: string) =>
      s
        .toLowerCase()
        .split(/[^a-z0-9]+/)
        .filter((w) => w.length >= 3);
    return [
      ...FAMILY_HINTS[family].map((word) => ({ word, weight: 10 })),
      ...words(def?.label ?? '')
        .filter((w) => w.length >= 4 && !SKIP_WORDS.includes(w))
        .map((word) => ({ word, weight: 6 })),
      ...words(roomName ?? '').map((word) => ({ word, weight: 2 })),
    ];
  }, [family, def?.label, roomName]);
  const suggestions = useMemo(
    () => (plugId ? [] : suggestPlugs(states, hints)),
    [states, hints, plugId],
  );

  const powerState = powerId ? states[powerId] : undefined;
  const watts = powerState
    ? toWatts(powerState.state, powerState.attributes.unit_of_measurement)
    : null;
  const th = thresholdsFor(family, runAbove);
  const status = runStatus({
    powerW: watts,
    switchOn: plugId && states[plugId] ? states[plugId].state === 'on' : undefined,
    thresholds: th,
    history: buf,
  });
  const suggested = suggestRunAbove(family, [
    ...(buf ?? []).map((s) => s.w),
    ...(watts == null ? [] : [watts]),
  ]);

  if (!plugId && !powerId && !open) {
    return (
      <div className="field plug-link">
        <button type="button" className="btn" onClick={() => setOpen(true)}>
          <PlugsConnectedIcon size={14} /> Make it smart with a plug
        </button>
        <small className="field-note">
          For an appliance that is not smart: a smart plug that reports watts tells the dashboard
          when it is running.
        </small>
      </div>
    );
  }

  return (
    <div className="field plug-link" role="group" aria-label="Smart plug">
      <MonoLabel>Smart plug</MonoLabel>
      <PlugPicker plugId={plugId} suggestions={suggestions} states={states} onChoose={choosePlug} />
      {plugId && !powerId && (
        <>
          <small className="field-note warn">
            No power sensor found for this plug. Pick the one that reads its watts.
          </small>
          <EntityPicker
            label="Power sensor (watts)"
            value={undefined}
            onChange={(p) => p && setParams({ powerEntity: p })}
            domains={['sensor']}
          />
        </>
      )}
      {powerId && (
        <PowerSection
          powerId={powerId}
          family={family}
          watts={watts}
          status={status}
          suggested={suggested}
          saved={th.runAbove}
          onSave={(w) => setParams({ runAbove: w })}
          onClear={() => setParams({ powerEntity: undefined })}
        />
      )}
      {(plugId || powerId) && (
        <button
          type="button"
          className="btn"
          onClick={() => {
            choosePlug(undefined);
            setOpen(false);
          }}
        >
          Remove plug
        </button>
      )}
    </div>
  );
}
