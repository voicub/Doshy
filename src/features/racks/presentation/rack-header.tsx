'use client';
import { useMemo } from 'react';
import Eyebrow from '@/core/components/ui/eyebrow';
import Numeral from '@/core/components/ui/numeral';
import { openRackView } from '@/features/racks/application/rack-commands.utils';
import { useRackLight } from '@/features/racks/application/use-rack-light';
import { useRackFacts } from '@/features/racks/application/use-rack-panel';
import type { Item } from '@/features/plans/domain/plan.model';
import { capacityLine, extraFacts } from '@/features/racks/domain/rack-header.utils';
import { gearName, kindLabel, uniqueNames } from '@/features/racks/domain/rack-names.utils';
import RackLightButton from './rack-light-button';

/** The rack's name, the switcher between racks, and the capacity line: `23 of 42U used, 410 W, 31 C max` with serif numerals. A draw that is not measured says it is estimated. */
export default function RackHeader({ rack, racks }: { rack: Item; racks: readonly Item[] }) {
  const f = useRackFacts(rack.id);
  const names = useMemo(() => uniqueNames(racks), [racks]);
  const extra = extraFacts(f);
  const note =
    f.wattsFrom === 'estimated' ? 'estimated' : f.wattsFrom === 'mixed' ? 'partly estimated' : '';
  const name = gearName(rack);
  const lightEntity = rack.rack?.light?.entity;
  const light = useRackLight(lightEntity);
  return (
    <header className="rkp-head">
      <RackLightButton rack={rack} />
      <Eyebrow>{rack.gear?.label ? kindLabel(rack.kind) : 'Rack'}</Eyebrow>
      {racks.length > 1 ? (
        <label className="rkp-switch">
          <span className="sr-only">Switch rack</span>
          <select
            className="hud-name"
            value={rack.id}
            onChange={(e) => openRackView(e.target.value)}
          >
            {racks.map((r) => (
              <option key={r.id} value={r.id}>
                {names.get(r.id)}
              </option>
            ))}
          </select>
        </label>
      ) : (
        <h3 className="hud-name rkp-name">{name}</h3>
      )}
      <p className="rkp-cap" title={capacityLine(f)}>
        <span>
          <Numeral size="sm" value={f.usedU} /> of <Numeral size="sm" value={f.capacity} unit="U" />{' '}
          used
        </span>
        {f.wattsFrom !== 'none' && (
          <span>
            <Numeral size="sm" value={f.watts} unit=" W" />
            {note && <em className="rkp-est"> {note}</em>}
          </span>
        )}
        {lightEntity && (
          <span>Light {light.state === 'unavailable' ? 'not answering' : light.state}</span>
        )}
        {f.maxTempC !== null && (
          <span>
            <Numeral size="sm" value={f.maxTempC} unit=" C" /> max
          </span>
        )}
      </p>
      {extra.length > 0 && (
        <dl className="rkp-extra">
          {extra.map((x) => (
            <div key={x.label}>
              <dt>{x.label}</dt>
              <dd>{x.text}</dd>
            </div>
          ))}
        </dl>
      )}
    </header>
  );
}
