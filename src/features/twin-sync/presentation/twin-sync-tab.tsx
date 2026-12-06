'use client';
import { useMemo, useState } from 'react';
import PanelState from '@/core/components/ui/panel-state';
import { plainError } from '@/core/utils/plain-error.utils';
import { useStore } from '@/features/plans/application/plans.store';
import { levelsOf } from '@/features/plans/domain/levels.utils';
import { useTwin } from '@/features/twin-sync/application/twin.store';
import {
  NEW_LEVEL,
  SKIP,
  defaultChoice,
  planSync,
  type SyncChoice,
  type SyncPlan,
  type SyncResult,
} from '@/features/twin-sync/domain/twin-sync.utils';
import type { HaRegistry } from '@/features/twin-sync/domain/twin-registry.model';

const plural = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;

const toggle = (list: string[], key: string, on: boolean): string[] =>
  on ? list.filter((k) => k !== key) : [...list, key];

function Preview({ registry, onDone }: { registry: HaRegistry; onDone: (r: SyncResult) => void }) {
  const plan = useStore((s) => s.plan);
  const [snap] = useState(() => {
    const s = useStore.getState();
    const input = { plan: s.plan, states: s.states, registry, now: Date.now() };
    const sync = planSync(input);
    return { sync, choice: defaultChoice(sync) };
  });
  const [choice, setChoice] = useState<SyncChoice>(snap.choice);
  const sync: SyncPlan = snap.sync;
  const levels = useMemo(() => levelsOf(plan), [plan]);
  const byArea = useMemo(() => {
    const m = new Map<string, typeof sync.placements>();
    for (const p of sync.placements) m.set(p.areaName, [...(m.get(p.areaName) ?? []), p]);
    return [...m.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [sync]);
  const run = useTwin((s) => s.sync);

  const addedRooms = sync.rooms.filter((r) => !choice.skipAreas.includes(r.areaId));
  const placing = sync.placements.filter(
    (p) =>
      !choice.skipDevices.includes(p.key) && (p.roomId || !choice.skipAreas.includes(p.areaId)),
  );
  const newLevels = sync.floors.filter((f) => choice.floorLevel[f.floorId] === NEW_LEVEL).length;
  const nothing = !newLevels && !addedRooms.length && !placing.length && !sync.pins.length;

  return (
    <>
      <p className="field-note">
        Nothing changes until you press the button below. The sync only adds: what you drew or moved
        stays exactly as it is, and anything Home Assistant no longer has is listed for you to
        decide.
      </p>
      {registry.source === 'template' && (
        <p className="field-note warn">
          This Home Assistant token cannot read the device registry, so devices are placed by their
          area only and disabled devices cannot be told apart.
        </p>
      )}
      {sync.floors.length > 0 && (
        <section>
          <h3 className="tw-h">Floors</h3>
          <ul className="tw-rows">
            {sync.floors.map((f) => (
              <li key={f.floorId}>
                <label>
                  <span>{f.name}</span>
                  <select
                    value={choice.floorLevel[f.floorId] ?? SKIP}
                    onChange={(e) =>
                      setChoice({
                        ...choice,
                        floorLevel: { ...choice.floorLevel, [f.floorId]: e.target.value },
                      })
                    }
                  >
                    <option value={NEW_LEVEL}>Add as a new level</option>
                    {levels.map((l) => (
                      <option key={l.id} value={l.id}>
                        Use the level "{l.name}"
                      </option>
                    ))}
                    <option value={SKIP}>Leave out</option>
                  </select>
                </label>
              </li>
            ))}
          </ul>
        </section>
      )}
      {sync.pins.length > 0 && (
        <section>
          <h3 className="tw-h">Rooms you already have</h3>
          <p className="field-note">
            These rooms are matched to an area by name. The match is saved, so renaming a room later
            keeps it.
          </p>
          <ul className="tw-rows">
            {sync.pins.map((p) => (
              <li key={p.roomId}>
                {p.roomName} <span className="tw-dim">is the area {p.areaNames.join(', ')}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
      {sync.rooms.length > 0 && (
        <section>
          <h3 className="tw-h">New rooms from areas</h3>
          <ul className="tw-rows">
            {sync.rooms.map((r) => (
              <li key={r.areaId}>
                <label className="tw-check">
                  <input
                    type="checkbox"
                    checked={!choice.skipAreas.includes(r.areaId)}
                    onChange={(e) =>
                      setChoice({
                        ...choice,
                        skipAreas: toggle(choice.skipAreas, r.areaId, e.target.checked),
                      })
                    }
                  />
                  <span>
                    {r.name}{' '}
                    <span className="tw-dim">{plural(r.devices, 'device', 'devices')}</span>
                  </span>
                </label>
              </li>
            ))}
          </ul>
          <label className="tw-check">
            <input
              type="checkbox"
              checked={choice.doors}
              onChange={(e) => setChoice({ ...choice, doors: e.target.checked })}
            />
            <span>Join neighbouring new rooms with doors</span>
          </label>
          <p className="field-note">
            New rooms are packed in a block beside what is on the level. Sizes follow the number of
            devices; move and resize them afterwards.
          </p>
        </section>
      )}
      {byArea.length > 0 && (
        <section>
          <h3 className="tw-h">Devices to place ({placing.length})</h3>
          {byArea.map(([area, list]) => (
            <details key={area} className="tw-group">
              <summary>
                {area} <span className="tw-count">{list.length}</span>
              </summary>
              <ul className="tw-rows">
                {list.map((p) => (
                  <li key={p.key}>
                    <label className="tw-check">
                      <input
                        type="checkbox"
                        checked={!choice.skipDevices.includes(p.key)}
                        onChange={(e) =>
                          setChoice({
                            ...choice,
                            skipDevices: toggle(choice.skipDevices, p.key, e.target.checked),
                          })
                        }
                      />
                      <span>
                        {p.name} <span className="tw-dim">{p.label}</span>
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
            </details>
          ))}
          <p className="field-note">
            A device you untick is remembered as "skipped" and will not be offered again; you can
            bring it back in the health tab.
          </p>
        </section>
      )}
      {(sync.noArea > 0 || sync.emptyAreas > 0) && (
        <p className="field-note">
          {sync.noArea > 0 &&
            `${plural(sync.noArea, 'device has', 'devices have')} no area in Home Assistant and cannot be placed. `}
          {sync.emptyAreas > 0 &&
            `${plural(sync.emptyAreas, 'area is', 'areas are')} empty and get no room.`}
        </p>
      )}
      {sync.attention.length > 0 && (
        <section>
          <h3 className="tw-h">Needs your decision ({sync.attention.length})</h3>
          <p className="field-note">
            Home Assistant no longer has these or moved them. The sync never deletes: decide each in
            the health tab.
          </p>
          <ul className="tw-rows">
            {sync.attention.slice(0, 8).map((f) => (
              <li key={f.id}>
                {f.title} <span className="tw-dim">{f.entity}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
      <div className="tw-apply">
        <p role="status">
          {nothing
            ? 'The plan already has everything from Home Assistant.'
            : `Will add ${plural(newLevels, 'level', 'levels')}, ${plural(addedRooms.length, 'room', 'rooms')} and ${plural(placing.length, 'device marker', 'device markers')}${
                sync.pins.length
                  ? `, and match ${plural(sync.pins.length, 'room', 'rooms')} to areas`
                  : ''
              }. One undo step.`}
        </p>
        <button
          className="btn tw-primary"
          disabled={nothing}
          onClick={() => {
            const r = run(sync, choice);
            if (r) onDone(r);
          }}
        >
          Apply to the plan
        </button>
      </div>
    </>
  );
}

export default function TwinSyncTab() {
  const { registry, status, error, load } = useTwin();
  const syncedAt = useStore((s) => s.plan.twin?.syncedAt);
  const [done, setDone] = useState<SyncResult | null>(null);
  const [round, setRound] = useState(0);
  if (!registry)
    return (
      <PanelState
        loading={status !== 'error'}
        label="Reading Home Assistant"
        error={status === 'error' ? error || true : null}
        errorTitle="Could not read Home Assistant"
        errorText={plainError(error, 'Home Assistant could not be read.')}
        still="Your plan and furniture still work."
        onRetry={() => void load(true)}
      />
    );
  return (
    <>
      {syncedAt && <p className="field-note">Last synced {new Date(syncedAt).toLocaleString()}.</p>}
      {done && (
        <p className="tw-clear" role="status">
          Done: {plural(done.levels, 'level', 'levels')}, {plural(done.rooms, 'room', 'rooms')} and{' '}
          {plural(done.placed, 'device marker', 'device markers')} added. Undo brings the plan back
          as it was.
        </p>
      )}
      <Preview
        key={round}
        registry={registry}
        onDone={(r) => {
          setDone(r);
          setRound((n) => n + 1);
        }}
      />
      <button
        className="btn"
        onClick={() => {
          void load(true);
          setDone(null);
          setRound((n) => n + 1);
        }}
      >
        Read Home Assistant again
      </button>
    </>
  );
}
