'use client';
import { LinkBreakIcon } from '@phosphor-icons/react';
import { useMemo } from 'react';
import { WALL_T } from '@/features/plans/domain/geometry.utils';
import { levelIdOf, planOfLevel } from '@/features/plans/domain/levels.utils';
import { useAreas } from '@/features/devices/application/ha-areas.store';
import { useStore } from '@/features/plans/application/plans.store';
import { useVp } from '@/core/hooks/use-vp';
import EntityPicker from '@/features/devices/presentation/entity-picker';
import { MakeItButton } from '@/features/automations/presentation/make-it-button';
import '@/core/components/ui/compact-link.css';
import HudPanel from '@/core/components/ui/hud-panel';
import { closeInspector } from '@/features/plan-editor/application/close-inspector.utils';
import { areasNear } from './link-parts';
import { ItemLink } from './item-link';
import { RoomLink } from './room-link';

const OPENING_DOMAINS = ['binary_sensor', 'cover', 'sensor', 'switch']; // a garage door is often a relay switch: "on" reads as open
function OpeningLink({ id }: { id: string }) {
  const plan = useStore((s) => s.plan);
  const patch = useStore((s) => s.patch);
  const tiny = useVp().vp !== 'regular';
  const areas = useAreas((s) => s.areas);
  const o = plan.openings.find((x) => x.id === id);
  const wall = o && plan.walls.find((w) => w.id === o.wallId);
  const prefer = useMemo(
    () =>
      wall
        ? areasNear(
            planOfLevel(plan, levelIdOf(plan, wall)),
            { x: (wall.a.x + wall.b.x) / 2, y: (wall.a.y + wall.b.y) / 2 },
            areas,
            WALL_T + 0.1,
          )
        : [],
    [plan, wall, areas],
  );
  if (!o) return null;
  return (
    <HudPanel
      title="Link"
      meta={o.type === 'door' ? 'Door' : 'Window'}
      onClose={closeInspector}
      className="inspector link-sheet"
    >
      <EntityPicker
        label="Contact sensor, cover or switch"
        value={o.entity}
        onChange={(entity) => patch('opening', o.id, { entity })}
        domains={OPENING_DOMAINS}
        preferAreas={prefer}
      />
      {!tiny && (
        <button
          className="btn"
          disabled={!o.entity}
          onClick={() => patch('opening', o.id, { entity: undefined })}
        >
          <LinkBreakIcon size={14} /> Clear link
        </button>
      )}
      {o.entity && <MakeItButton entity={o.entity} />}
    </HudPanel>
  );
}

/** What a selection is linked to in Home Assistant: an entity for furniture and openings, areas and sensors for rooms. */
export default function LinkInspector({
  type,
  id,
}: {
  type: 'item' | 'room' | 'opening';
  id: string;
}) {
  if (type === 'item') return <ItemLink id={id} />;
  if (type === 'room') return <RoomLink id={id} />;
  return <OpeningLink id={id} />;
}
