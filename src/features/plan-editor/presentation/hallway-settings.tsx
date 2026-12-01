'use client';
import { useEffect, useMemo, useState } from 'react';
import {
  HALL_FLOORS,
  HALL_LEN_MAX,
  HALL_LEN_MIN,
  HALL_W_MAX,
  HALL_W_MIN,
  NEIGHBOUR_MATERIALS,
  NEIGHBOURS_MAX,
  normalizeHallLook,
} from '@/features/plans/domain/hallway-look.utils';
import { hallwayOf } from '@/features/plans/domain/hallway.utils';
import { useStore } from '@/features/plans/application/plans.store';
import MonoLabel from '@/core/components/ui/mono-label';
import NumField from '@/core/components/ui/num-field';
import { Choice, HallColour, OnOff, Section, setHallway } from './hallway-fields';
import { LiftSettings, StairwellSettings } from './hallway-door-settings';
import {
  DOOR_SWATCHES,
  LIGHT_SWATCHES,
  WALL_SWATCHES,
} from './hallway-swatches.utils';
import './hallway-settings.css';

const set = setHallway;

/** The flat's number plate: a few characters, saved when the field is left or Enter is pressed (one undo step). */
function PlateField({ value }: { value: string }) {
  const [text, setText] = useState(value);
  useEffect(() => setText(value), [value]);
  const commit = () => set({ flat: { number: text.trim() || undefined } });
  return (
    <div className="hall-row">
      <MonoLabel>Number on your door</MonoLabel>
      <input
        className="hall-text"
        value={text}
        maxLength={4}
        inputMode="text"
        aria-label="Number on your door"
        onChange={(e) => setText(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
      />
    </div>
  );
}

/** Everything about how the building's shared corridor looks and works: size, walls, the doors and the lift. Shown when the entrance is "Building hallway". */
export default function HallwaySettings() {
  const saved = useStore((s) => s.plan.building?.hallway);
  const exitBlocked = useStore((s) => hallwayOf(s.plan)?.exit.clear === false);
  const look = useMemo(() => normalizeHallLook(saved), [saved]);
  const { flat, neighbours: nb, stairDoor: sd, lift } = look;
  return (
    <div className="hall-settings" role="group" aria-label="Corridor settings">
      <Section title="Corridor">
        <div className="grid3">
          <NumField
            label="Length"
            unit="m"
            value={look.length}
            step={0.1}
            min={HALL_LEN_MIN}
            max={HALL_LEN_MAX}
            live={false}
            onChange={(length) => set({ length })}
          />
          <NumField
            label="Width"
            unit="m"
            value={look.width}
            step={0.05}
            min={HALL_W_MIN}
            max={HALL_W_MAX}
            live={false}
            onChange={(width) => set({ width })}
          />
        </div>
        <p className="hint">
          The corridor stops where a wall or room of your flat is in its way, so a long one may come
          out shorter.
        </p>
        <HallColour
          label="Walls"
          value={look.wallColor}
          swatches={WALL_SWATCHES}
          fallback={look.wallColor}
          onChange={(wallColor) => set({ wallColor })}
        />
        <Choice
          label="Floor"
          value={look.floor}
          options={HALL_FLOORS}
          names={{
            terrazzo: 'Terrazzo',
            tile: 'Tile',
            wood: 'Wood',
            concrete: 'Concrete',
            carpet: 'Carpet',
          }}
          onChange={(floor) => set({ floor })}
        />
        <HallColour
          label="Light"
          value={look.lightColor}
          swatches={LIGHT_SWATCHES}
          fallback={look.lightColor}
          onChange={(lightColor) => set({ lightColor })}
        />
        <OnOff
          label="Window at the far end"
          value={look.windows}
          onChange={(windows) => set({ windows })}
        />
        <OnOff
          label="Fire extinguisher"
          value={look.extinguisher}
          onChange={(extinguisher) => set({ extinguisher })}
        />
        <OnOff
          label="Mailboxes"
          value={look.mailboxes}
          onChange={(mailboxes) => set({ mailboxes })}
        />
      </Section>

      <Section title="Your door">
        <PlateField value={flat.number} />
        <OnOff label="Doormat" value={flat.mat} onChange={(mat) => set({ flat: { mat } })} />
        <p className="hint">
          The colour and style of your own front door: pick the door in the plan.
        </p>
      </Section>

      <Section title="Neighbours">
        <div className="grid3">
          <NumField
            label="Doors"
            unit=""
            value={nb.count}
            step={1}
            min={0}
            max={NEIGHBOURS_MAX}
            live={false}
            onChange={(count) => set({ neighbours: { count } })}
          />
          <NumField
            label="First number"
            unit=""
            value={nb.first}
            step={1}
            min={1}
            max={999}
            live={false}
            onChange={(first) => set({ neighbours: { first } })}
          />
        </div>
        <HallColour
          label="Door colour"
          value={nb.color}
          swatches={DOOR_SWATCHES}
          fallback="#5b4332"
          usual="Mixed colours"
          onChange={(color) => set({ neighbours: { color } })}
        />
        <Choice
          label="Door material"
          value={nb.material}
          options={NEIGHBOUR_MATERIALS}
          names={{ painted: 'Painted', wood: 'Wood', steel: 'Steel' }}
          onChange={(material) => set({ neighbours: { material } })}
        />
        <Choice
          label="Doormats"
          value={nb.mats}
          options={['one', 'all', 'none'] as const}
          names={{ one: 'One', all: 'All', none: 'None' }}
          onChange={(m) => set({ neighbours: { mats: m === 'one' ? undefined : m === 'all' } })}
        />
        <p className="hint">
          Doors only fit where there is room beside the lift, so a short corridor shows fewer.
        </p>
      </Section>

      <StairwellSettings look={sd} blocked={exitBlocked} />

      <LiftSettings look={lift} />
    </div>
  );
}
