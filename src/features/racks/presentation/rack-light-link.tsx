'use client';
import { useEffect } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useAreas } from '@/features/devices/application/ha-areas.store';
import EntityPicker from '@/features/devices/presentation/entity-picker';
import { useStore } from '@/features/plans/application/plans.store';
import type { Item } from '@/features/plans/domain/plan.model';
import { rackPatch } from '@/features/racks/application/use-rack-edit';
import { gearName } from '@/features/racks/domain/rack-names.utils';
import { useRackLight } from '@/features/racks/application/use-rack-light';
import {
  DEFAULT_STRIP_COLOR,
  DEFAULT_STRIP_STYLE,
  suggestLightEntity,
  type LightCandidate,
  type LightKind,
} from '@/features/racks/domain/rack-light.utils';
import { cleanRackLight, cleanRackMeta } from '@/features/racks/domain/rack-sanitize.utils';
import {
  RACK_LIGHT_STYLES,
  type RackLight,
  type RackLightStyle,
} from '@/features/racks/domain/rack.model';

/** Lights first, then plain switches (an LED controller behind a relay). */
const LIGHT_DOMAINS = ['light', 'switch'];

const STYLE_WORD: Record<RackLightStyle, string> = {
  perimeter: 'All edges (front and back rails, top and bottom)',
  'front-rails': 'Front rails',
  top: 'Top edge',
  all: 'Everything',
};

const STATE_WORD: Record<LightKind, string> = {
  on: 'The light is on now. Tap its bulb on the rack in the home view to switch it.',
  off: 'The light is off now. Tap its bulb on the rack in the home view to switch it.',
  unavailable: 'Home Assistant says this light is unavailable, so the strip shows grey.',
};

/** Change the strip's settings: one undo step. An entry set to undefined is removed. */
export function setRackLight(rack: Item, patch: Partial<RackLight>): boolean {
  const light = cleanRackLight({ ...rack.rack?.light, ...patch });
  return rackPatch(rack.id, { rack: cleanRackMeta({ ...rack.rack, light }) });
}

/** The light Doshy would pick for this rack from what Home Assistant knows ("rack led", "server rack light", "homelab strip", the rack's name), or undefined. */
function useLightSuggestion(rack: Item): LightCandidate | undefined {
  const load = useAreas((s) => s.load);
  useEffect(() => void load(), [load]);
  const area = useAreas((s) => s.entityArea);
  const names = useAreas(useShallow((s) => Object.fromEntries(s.areas.map((a) => [a.id, a.name]))));
  const name = gearName(rack);
  const id = useStore((s) => {
    const list: LightCandidate[] = [];
    for (const st of Object.values(s.states)) {
      if (!st.entity_id.startsWith('light.')) continue;
      const a = area[st.entity_id];
      list.push({
        entity_id: st.entity_id,
        name: st.attributes.friendly_name,
        area: a ? names[a] : undefined,
      });
    }
    return suggestLightEntity({ name }, list)?.entity_id ?? '';
  });
  const friendly = useStore((s) => (id ? s.states[id]?.attributes.friendly_name : undefined));
  return id ? { entity_id: id, name: friendly } : undefined;
}

/**
 * The inspector section `Rack lighting`: the light (or switch) that drives the strip inside the rack, where the strip runs and the colour it shows when the light gives none.
 * While nothing is linked, the light Doshy suggests is offered with one press.
 */
export default function RackLightLink({ rack, editable }: { rack: Item; editable: boolean }) {
  const light = rack.rack?.light;
  const suggestion = useLightSuggestion(rack);
  const reading = useRackLight(light?.entity);
  return (
    <fieldset className="rk-light" disabled={!editable}>
      <legend className="eyebrow">Rack lighting</legend>
      <EntityPicker
        label="Strip light"
        value={light?.entity}
        onChange={(entity) => setRackLight(rack, { entity })}
        domains={LIGHT_DOMAINS}
        fit={LIGHT_DOMAINS}
      />
      {light?.entity && (
        <small className="field-note" role="status">
          {STATE_WORD[reading.state]}
        </small>
      )}
      {editable && !light?.entity && suggestion && (
        <p className="rk-suggest">
          <span>Looks like a rack light: {suggestion.name ?? suggestion.entity_id}.</span>
          <button
            type="button"
            className="btn"
            onClick={() => setRackLight(rack, { entity: suggestion.entity_id })}
          >
            Use it
          </button>
        </p>
      )}
      <label className="field">
        <span>Strip runs along</span>
        <select
          value={light?.style ?? DEFAULT_STRIP_STYLE}
          onChange={(e) => setRackLight(rack, { style: e.target.value as RackLightStyle })}
        >
          {RACK_LIGHT_STYLES.map((s) => (
            <option key={s} value={s}>
              {STYLE_WORD[s]}
            </option>
          ))}
        </select>
      </label>
      <div className="field rk-light-color">
        <label>
          <span>Colour when the light gives none</span>
          <input
            type="color"
            value={light?.color ?? DEFAULT_STRIP_COLOR}
            onChange={(e) => setRackLight(rack, { color: e.target.value })}
          />
        </label>
        {light?.color && (
          <button
            type="button"
            className="btn"
            onClick={() => setRackLight(rack, { color: undefined })}
          >
            Warm white
          </button>
        )}
      </div>
      <small className="field-note">
        Drawn inside the rack as a flat glow: no real light, nothing to slow the view. A guest sees
        the strip in this colour, never the light itself.
      </small>
    </fieldset>
  );
}
