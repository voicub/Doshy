'use client';
import { useEffect, useRef, useState } from 'react';
import type { Def } from '@/features/catalog/domain/catalog.utils';
import MonoLabel from '@/core/components/ui/mono-label';
import NumField from '@/core/components/ui/num-field';
import { Group } from '@/features/plan-editor/presentation/inspector-shared';
import { useStore } from '@/features/plans/application/plans.store';
import type { Item } from '@/features/plans/domain/plan.model';
import {
  commitDeskHeight,
  moveDesk,
  sendDeskHeight,
  storeDeskMemory,
} from '@/features/standing-desk/application/desk-command.service';
import {
  entityHeight,
  isDeskControllable,
} from '@/features/standing-desk/domain/desk-entity.utils';
import {
  MEMORY_SLOTS,
  deskHeight,
  deskMemory,
  deskPresets,
  deskRange,
} from '@/features/standing-desk/domain/desk-height.utils';
import { isDeskSensor } from '@/features/standing-desk/domain/desk-sensor.utils';
import DeskAttachOptions from './desk-attach-options';
import DeskSensorOptions from './desk-sensor-options';
import './desk-options.css';

const SEND_DELAY_MS = 500; // a drag or a held stepper tells a real desk once it settles, not on every step
const SLOTS = Array.from({ length: MEMORY_SLOTS }, (_, i) => i + 1);

/** Slider drags are one undo step. */
const gesture = {
  onPointerDown: () => useStore.getState().beginEdit(),
  onPointerUp: () => useStore.getState().endEdit(),
  onBlur: () => useStore.getState().gesture && useStore.getState().endEdit(),
};

/**
 * The height of a sit-stand desk: a number, a slider, Sitting and Standing, four memories, and what a linked real desk reports. Everything standing on the desk
 * moves with it. A change is one undo step; a linked cover or number is told once the change settles.
 */
export default function DeskOptions({ item, def }: { item: Item; def: Def }) {
  const range = deskRange(def);
  const st = useStore((s) => (item.entity ? s.states[item.entity] : undefined));
  const timer = useRef<number | undefined>(undefined);
  const [problem, setProblem] = useState<string | null>(null);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  if (!range) return null;

  const h = deskHeight(item.params, range);
  const presets = deskPresets(range);
  const real = entityHeight(st, range);
  const controls = isDeskControllable(item.entity);
  const sensor = isDeskSensor(item.entity);
  const change = (v: number) => {
    commitDeskHeight(item.id, v);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(
      () => void sendDeskHeight(item.id).then(setProblem),
      SEND_DELAY_MS,
    );
  };
  const go = (v: number) => {
    window.clearTimeout(timer.current);
    void moveDesk(item.id, v).then(setProblem);
  };
  const near = (v: number | null) => v !== null && Math.abs(h - v) < 0.005;

  return (
    <>
      <Group label="Height" className="ins-desk">
        <NumField
          label="Desktop height"
          unit="m"
          value={h}
          min={range.lo}
          max={range.hi}
          step={0.01}
          onChange={change}
        />
        <label className="desk-slider">
          <MonoLabel>
            Sitting {range.lo.toFixed(2)} m to standing {range.hi.toFixed(2)} m
          </MonoLabel>
          <input
            type="range"
            className="rng"
            min={range.lo}
            max={range.hi}
            step={0.01}
            value={h}
            aria-label="Desktop height"
            aria-valuetext={`${h.toFixed(2)} metres`}
            onChange={(e) => change(Number(e.target.value))}
            onKeyUp={() => void sendDeskHeight(item.id).then(setProblem)}
            {...gesture}
            onPointerUp={() => {
              gesture.onPointerUp();
              void sendDeskHeight(item.id).then(setProblem);
            }}
          />
        </label>
        <div className="presets" role="group" aria-label="Height presets">
          <button
            type="button"
            className="preset"
            aria-pressed={near(presets.sit)}
            onClick={() => go(presets.sit)}
          >
            Sitting {presets.sit.toFixed(2)}
          </button>
          <button
            type="button"
            className="preset"
            aria-pressed={near(presets.stand)}
            onClick={() => go(presets.stand)}
          >
            Standing {presets.stand.toFixed(2)}
          </button>
        </div>
        <MonoLabel>Memory</MonoLabel>
        <div className="desk-mem" role="group" aria-label="Memory heights">
          {SLOTS.map((slot) => {
            const v = deskMemory(item.params, range, slot);
            return (
              <div key={slot} className="desk-mem-row">
                <button
                  type="button"
                  className="preset"
                  disabled={v === null}
                  aria-pressed={near(v)}
                  onClick={() => v !== null && go(v)}
                >
                  {v === null ? `Memory ${slot}: empty` : `Memory ${slot}: ${v.toFixed(2)}`}
                </button>
                <button
                  type="button"
                  className="preset"
                  aria-label={`Store ${h.toFixed(2)} metres in memory ${slot}`}
                  onClick={() => storeDeskMemory(item.id, slot)}
                >
                  Save here
                </button>
              </div>
            );
          })}
        </div>
        <small className="field-note">
          Things standing on the desk go up and down with it, and keep their place on it. In the
          Live view, hold the arrows on the keypad under the front edge, or double click an arrow
          for memory 1 or 2.
        </small>
        {sensor && (
          <small className="field-note">
            A contact sensor decides what the 3D desk shows. This height is what it shows while the
            sensor is unavailable, and where the things on the desk were placed.
          </small>
        )}
        {problem && (
          <small className="field-note warn" role="alert">
            {problem}
          </small>
        )}
        {item.entity && !sensor && (
          <small className="field-note" role="status">
            {real !== null
              ? `${st?.attributes.friendly_name ?? item.entity} reports ${real.toFixed(2)} m, and the 3D desk follows it. `
              : `${item.entity} has no height to show yet. `}
            {controls
              ? 'Changing the height here moves the real desk too.'
              : 'It only reports: the real desk is not moved from here.'}
          </small>
        )}
        <DeskAttachOptions item={item} />
      </Group>
      <DeskSensorOptions item={item} range={range} />
    </>
  );
}
