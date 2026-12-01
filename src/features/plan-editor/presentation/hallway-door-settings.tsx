'use client';
import {
  LIFT_AT,
  LIFT_FINISHES,
  LIFT_INTERIORS,
  LIFT_SPEEDS,
  LIFT_W_MAX,
  LIFT_W_MIN,
  STAIR_ENDS,
  type HallLook,
} from '@/features/plans/domain/hallway-look.utils';
import type { HallDoorState } from '@/features/plans/domain/plan.model';
import EntityPicker from '@/features/devices/presentation/entity-picker';
import NumField from '@/core/components/ui/num-field';
import { Choice, HallColour, OnOff, Section, setHallway } from './hallway-fields';
import { STAIR_SWATCHES, STATE_NAMES } from './hallway-swatches.utils';

const STATES: readonly HallDoorState[] = ['auto', 'open', 'closed'];

/** The Home Assistant entity a door or lift follows, so the picture shows its real state. */
function Linked({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string | null;
  onChange: (v?: string) => void;
}) {
  return (
    <EntityPicker
      label={label}
      value={value ?? undefined}
      onChange={onChange}
      domains={['cover', 'binary_sensor', 'sensor', 'switch', 'input_boolean']}
      fit={['cover', 'binary_sensor']}
    />
  );
}

/** The stairwell door at the end of the corridor: which end, how it looks, whether it opens, and the Home Assistant door it follows. */
export function StairwellSettings({
  look,
  blocked,
}: {
  look: HallLook['stairDoor'];
  blocked: boolean;
}) {
  const sd = look;
  const set = setHallway;
  return (
    <Section title="Stairwell door">
      <Choice
        label="Which end"
        value={sd.end}
        options={STAIR_ENDS}
        names={{ auto: 'Shorter side', left: 'Left', right: 'Right' }}
        onChange={(end) => set({ stairDoor: { end } })}
      />
      <p className="hint">
        Left and right are as you step out of your own door. In first person this door leads down to
        the street.
      </p>
      <HallColour
        label="Door colour"
        value={sd.color}
        swatches={STAIR_SWATCHES}
        fallback={sd.color}
        onChange={(color) => set({ stairDoor: { color } })}
      />
      <OnOff
        label="Door window"
        value={sd.glass}
        on="Glass"
        off="Solid"
        onChange={(glass) => set({ stairDoor: { glass } })}
      />
      <OnOff
        label="Exit sign"
        value={sd.exitSign}
        onChange={(exitSign) => set({ stairDoor: { exitSign } })}
      />
      <Choice
        label="Door"
        value={sd.state}
        options={STATES}
        names={STATE_NAMES.stair}
        onChange={(state) => set({ stairDoor: { state } })}
      />
      <Linked
        label="Follow a Home Assistant door"
        value={sd.entity}
        onChange={(entity) => set({ stairDoor: { entity } })}
      />
      {blocked && (
        <p className="hint warn">
          A wall or room stands outside the stairwell door, so it stays shut. Move it, or use the
          lift.
        </p>
      )}
    </Section>
  );
}

/** The lift on the far wall: where, how it looks, how fast it runs, whether it works, and the Home Assistant door it follows. */
export function LiftSettings({ look }: { look: HallLook['lift'] }) {
  const lift = look;
  const set = setHallway;
  return (
    <Section title="Lift">
      <OnOff label="Lift" value={lift.on} onChange={(on) => set({ lift: { on } })} />
      {lift.on && (
        <>
          <Choice
            label="Where"
            value={lift.at}
            options={LIFT_AT}
            names={{ near: 'Near the stairs', middle: 'Middle', far: 'Far end' }}
            onChange={(at) => set({ lift: { at } })}
          />
          <Choice
            label="Doors"
            value={lift.finish}
            options={LIFT_FINISHES}
            names={{ steel: 'Brushed steel', brass: 'Brass', black: 'Black' }}
            onChange={(finish) => set({ lift: { finish } })}
          />
          <Choice
            label="Inside"
            value={lift.interior}
            options={LIFT_INTERIORS}
            names={{ steel: 'Steel', wood: 'Wood', mirror: 'Mirror', white: 'White' }}
            onChange={(interior) => set({ lift: { interior } })}
          />
          <div className="grid3">
            <NumField
              label="Door width"
              unit="m"
              value={lift.width}
              step={0.02}
              min={LIFT_W_MIN}
              max={LIFT_W_MAX}
              live={false}
              onChange={(width) => set({ lift: { width } })}
            />
          </div>
          <OnOff
            label="Floor display"
            value={lift.indicator}
            onChange={(indicator) => set({ lift: { indicator } })}
          />
          <OnOff
            label="Call button"
            value={lift.button}
            onChange={(button) => set({ lift: { button } })}
          />
          <Choice
            label="Speed"
            value={lift.speed}
            options={LIFT_SPEEDS}
            names={{ slow: 'Slow', normal: 'Normal', fast: 'Fast' }}
            onChange={(speed) => set({ lift: { speed } })}
          />
          <Choice
            label="Door"
            value={lift.state}
            options={STATES}
            names={STATE_NAMES.lift}
            onChange={(state) => set({ lift: { state } })}
          />
          <Linked
            label="Follow a Home Assistant lift door"
            value={lift.entity}
            onChange={(entity) => set({ lift: { entity } })}
          />
          <p className="hint">
            In first person, walk at the open doors to ride to the street, and back in by the doors
            at the foot of the wall. An out of order lift does not run.
          </p>
        </>
      )}
    </Section>
  );
}
