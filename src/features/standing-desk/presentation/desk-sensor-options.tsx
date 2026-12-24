'use client';
import { useEffect, useState } from 'react';
import MonoLabel from '@/core/components/ui/mono-label';
import NumField from '@/core/components/ui/num-field';
import EntityPicker from '@/features/devices/presentation/entity-picker';
import { Group } from '@/features/plan-editor/presentation/inspector-shared';
import { useStore } from '@/features/plans/application/plans.store';
import type { Item } from '@/features/plans/domain/plan.model';
import { setDeskPreview } from '@/features/standing-desk/application/desk-live.runtime';
import type { DeskRange } from '@/features/standing-desk/domain/desk-height.utils';
import {
  SPEED_RANGE,
  deskSensorCfg,
  isDeskSensor,
  isLikelySensor,
  sensorTarget,
  strokeSeconds,
  withSensorSetting,
  type SensorKey,
} from '@/features/standing-desk/domain/desk-sensor.utils';

const BINARY = ['binary_sensor'];
type Test = 'up' | 'down' | null;

/** Centimetres to one decimal: the sitting height of a desk is often 72.5. */
const cm = (m: number) => Math.round(m * 1000) / 10;

/**
 * "Height adjustable (sensor)": link a contact sensor (on = standing, or sitting when reversed), the two heights and the speed of the real legs, and try the animation without
 * any sensor. The sensor only reports: nothing is ever sent to Home Assistant from here. The settings are `item.params` entries (desk-sensor.utils.ts).
 */
export default function DeskSensorOptions({ item, range }: { item: Item; range: DeskRange }) {
  const patch = useStore((s) => s.patch);
  const st = useStore((s) => (item.entity ? s.states[item.entity] : undefined));
  const [all, setAll] = useState(false);
  const [test, setTest] = useState<Test>(null);
  const linked = isDeskSensor(item.entity);
  const other = !!item.entity && !linked; // a cover, number or sensor with a height: the Height section follows it
  const cfg = deskSensorCfg(item.params, range);
  const ask = linked ? sensorTarget(st, cfg) : null;
  const set = (key: SensorKey, v: number | boolean) =>
    patch('item', item.id, { params: withSensorSetting(item.params, range, key, v) });

  useEffect(() => {
    setDeskPreview(item.id, test === null ? undefined : test === 'up' ? cfg.stand : cfg.sit);
  }, [item.id, test, cfg.sit, cfg.stand]);
  useEffect(() => () => setDeskPreview(item.id, undefined), [item.id]);

  return (
    <Group label="Height adjustable (sensor)" className="ins-desk">
      {other ? (
        <small className="field-note">
          This desk follows {item.entity}, a height reading. Unlink it in the Link mode to use a
          contact sensor instead.
        </small>
      ) : (
        <EntityPicker
          label="Desk position sensor"
          value={item.entity}
          onChange={(entity) => patch('item', item.id, { entity })}
          domains={BINARY}
          filter={all ? undefined : isLikelySensor}
        />
      )}
      {!other && (
        <label className="desk-check">
          <input type="checkbox" checked={all} onChange={(e) => setAll(e.target.checked)} /> Show
          every binary sensor, not only door, window, opening, occupancy and motion ones
        </label>
      )}
      <MonoLabel>Sensor on means</MonoLabel>
      <div className="presets" role="group" aria-label="Sensor on means">
        <button
          type="button"
          className="preset"
          aria-pressed={!cfg.invert}
          onClick={() => set('deskInvert', false)}
        >
          Standing
        </button>
        <button
          type="button"
          className="preset"
          aria-pressed={cfg.invert}
          onClick={() => set('deskInvert', true)}
        >
          Sitting
        </button>
      </div>
      <NumField
        label="Sitting height"
        unit="cm"
        value={cm(cfg.sit)}
        min={cm(range.lo)}
        max={cm(range.hi)}
        step={0.5}
        onChange={(v) => set('deskSit', v / 100)}
      />
      <NumField
        label="Standing height"
        unit="cm"
        value={cm(cfg.stand)}
        min={cm(range.lo)}
        max={cm(range.hi)}
        step={0.5}
        onChange={(v) => set('deskStand', v / 100)}
      />
      <NumField
        label="Leg speed"
        unit="cm/s"
        value={Math.round(cfg.speed * 1000) / 10}
        min={SPEED_RANGE.lo * 100}
        max={SPEED_RANGE.hi * 100}
        step={0.1}
        onChange={(v) => set('deskSpeed', v / 100)}
      />
      <small className="field-note">
        The legs travel {cm(range.lo)} to {cm(range.hi)} cm. A full stroke takes about{' '}
        {strokeSeconds(cfg)} s at this speed; the 3D desk starts moving when the sensor flips.
        Things on the desk go up and down with it. Nothing is sent to Home Assistant: a contact
        sensor only reports.
      </small>
      <MonoLabel>Try the animation</MonoLabel>
      <div className="presets" role="group" aria-label="Try the animation">
        <button
          type="button"
          className="preset"
          aria-pressed={test === 'up'}
          onClick={() => setTest(test === 'up' ? null : 'up')}
        >
          Test up
        </button>
        <button
          type="button"
          className="preset"
          aria-pressed={test === 'down'}
          onClick={() => setTest(test === 'down' ? null : 'down')}
        >
          Test down
        </button>
      </div>
      {linked && (
        <small className={`field-note ${ask === null ? 'warn' : ''}`} role="status">
          {ask === null
            ? `${item.entity} is unavailable: the desk holds its last height.`
            : `${st?.attributes.friendly_name ?? item.entity} is ${st?.state}: ${ask === cfg.stand ? 'standing' : 'sitting'}.`}
        </small>
      )}
    </Group>
  );
}
