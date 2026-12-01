'use client';
import { MAX_OVERHANG, MAX_PITCH, MIN_PITCH, ROOF_TYPES } from '@/features/plans/domain/roof.utils';
import { useStore } from '@/features/plans/application/plans.store';
import type { BuildingEntry, Roof } from '@/features/plans/domain/plan.model';
import { hallwayProblem, type HallwayProblem } from '@/features/plans/domain/hallway.utils';
import NumField from '@/core/components/ui/num-field';
import Segmented from '@/core/components/ui/segmented';
import { Group } from './inspector-shared';
import HallwaySettings from './hallway-settings';
import './building-panel.css';

const ENTRIES: readonly BuildingEntry[] = ['hallway', 'stairs', 'door'];
const ENTRY_LABEL: Record<BuildingEntry, string> = {
  hallway: 'Building hallway',
  stairs: 'Door with stairs',
  door: 'Door only',
};
const ENTRY_HINT: Record<BuildingEntry, string> = {
  hallway: "Your flat's door opens onto the shared corridor of the building.",
  stairs: 'Steps or stairs lead up to your door from outside.',
  door: 'Just a door, no corridor and no steps.',
};
const PROBLEM_HINT: Record<HallwayProblem, string> = {
  'no-door': 'No outside door at floor level on the lowest level, so there is no corridor to draw.',
  slanted:
    "The door's wall is at an angle, so the corridor cannot be drawn; the door keeps its steps.",
  blocked:
    'A wall or room is in the way of the corridor, so the door keeps its steps. Move what is outside the door, or pick Door only.',
};
/** How the building is entered, and its roof. */
export function EntranceAndRoof({ entry, roof }: { entry: BuildingEntry; roof: Roof | null }) {
  const { setEntry, setRoof } = useStore.getState();
  const problem = useStore((s) => hallwayProblem(s.plan));
  return (
    <>
      <Group label="Entrance">
        <Segmented
          label="Entrance"
          value={entry}
          options={ENTRIES}
          onChange={setEntry}
          format={(e) => ENTRY_LABEL[e]}
          className="entry-seg"
        />
        <p className="hint">{ENTRY_HINT[entry]}</p>
        {problem && <p className="hint warn">{PROBLEM_HINT[problem]}</p>}
        {entry === 'hallway' && !problem && <HallwaySettings />}
      </Group>

      {roof && (
        <Group label="Roof">
          <Segmented
            label="Roof type"
            value={roof.type}
            options={ROOF_TYPES}
            onChange={(t) => setRoof({ type: t })}
          />
          <div className="grid3">
            {roof.type !== 'flat' && (
              <NumField
                label="Pitch"
                unit="deg"
                value={roof.pitch}
                step={1}
                min={MIN_PITCH}
                max={MAX_PITCH}
                live={false}
                onChange={(pitch) => setRoof({ pitch })}
              />
            )}
            <NumField
              label="Overhang"
              unit="m"
              value={roof.overhang}
              step={0.05}
              min={0}
              max={MAX_OVERHANG}
              live={false}
              onChange={(overhang) => setRoof({ overhang })}
            />
          </div>
          <p className="hint">
            The roof covers the top level and shows with cut-away off; it is hidden while editing.
          </p>
        </Group>
      )}
    </>
  );
}
