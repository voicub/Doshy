'use client';
import { TrashIcon } from '@phosphor-icons/react';
import { CATALOG } from '@/features/catalog/domain/catalog.utils';
import { WALL_H, wallLen } from '@/features/plans/domain/geometry.utils';
import { doorSwingBlockers } from '@/features/plan-editor/domain/plan-ops-items.utils';
import {
  hingeForHand,
  hingeHand,
  openingEnd,
  openingStart,
  tFromEnd,
  tFromStart,
} from '@/features/plan-editor/domain/plan-ops-openings.utils';
import { outwardFacing, wallSides } from '@/features/plan-editor/domain/plan-ops-walls.utils';
import { HANDED, styleOf, swings } from '@/features/plans/domain/openings.utils';
import { useStore } from '@/features/plans/application/plans.store';
import type { Item, Opening, OpeningType, Room, Wall } from '@/features/plans/domain/plan.model';
import HudPanel from '@/core/components/ui/hud-panel';
import MonoLabel from '@/core/components/ui/mono-label';
import NumField from '@/core/components/ui/num-field';
import Segmented from '@/core/components/ui/segmented';
import OpeningGallery from './opening-gallery';
import { levelIdOf, planOfLevel } from '@/features/plans/domain/levels.utils';
import { Group, LevelTag } from './inspector-shared';
import { closeInspector } from '@/features/plan-editor/application/close-inspector.utils';
import { useOpeningEdit } from './use-opening-edit';
import type { Hand, Edit, DimKey } from './use-opening-edit';

const OPENING_TYPES: readonly OpeningType[] = ['door', 'window'];
const HANDS: readonly ('left' | 'right')[] = ['left', 'right'];
/** Which jamb the leaf hangs on, which way it opens, what it opens into and what blocks it. */
function OpensGroup({
  o,
  sideName,
  into,
  blockers,
}: {
  o: Opening;
  sideName: Record<Hand, string>;
  into: { name: string } | null | undefined;
  blockers: Item[];
}) {
  const patch = useStore((s) => s.patch);
  const swing = o.swing ?? 'left';
  const hand = hingeHand(o);
  return (
    <Group label="Opens">
      <Segmented
        label="Hinge side"
        value={hand}
        options={HANDS}
        onChange={(h) => patch('opening', o.id, { hinge: hingeForHand(h, swing) })}
        format={(h) => `Hinge ${h}`}
      />
      <Segmented
        label="Opens toward"
        value={swing}
        options={HANDS}
        onChange={(s) => patch('opening', o.id, { swing: s, hinge: hingeForHand(hand, s) })}
        format={(s) => sideName[s]}
      />
      <div className="presets">
        <button
          type="button"
          className="preset"
          onClick={() =>
            patch('opening', o.id, { hinge: (o.hinge ?? 'start') === 'start' ? 'end' : 'start' })
          }
        >
          Flip hinge
        </button>
        <button
          type="button"
          className="preset"
          onClick={() => patch('opening', o.id, { swing: swing === 'left' ? 'right' : 'left' })}
        >
          Flip side
        </button>
      </div>
      {into && <small className="field-note">Opens into: {into.name}</small>}
      {blockers.length > 0 && (
        <small className="field-note warn" role="status">
          Swing blocked by{' '}
          {[...new Set(blockers.map((b) => CATALOG[b.kind]?.label ?? b.kind))]
            .slice(0, 3)
            .join(', ')}
          {blockers.length > 3 ? ` and ${blockers.length - 3} more` : ''}.
        </small>
      )}
    </Group>
  );
}

/** Where the opening sits along its wall. */
function PositionOnWall({
  o,
  len,
  flagged,
  edit,
}: {
  o: Opening;
  len: number;
  flagged: (k: string) => boolean;
  edit: Edit;
}) {
  return (
    <Group label="Position on wall">
      <div className="grid3">
        <NumField
          label="From start"
          unit="m"
          value={openingStart(o, len)}
          step={0.05}
          invalid={flagged('from start')}
          onChange={(s) => edit({ t: tFromStart(s, o.width, len) }, ['From start'])}
        />
        <NumField
          label="From end"
          unit="m"
          value={openingEnd(o, len)}
          step={0.05}
          invalid={flagged('from end')}
          onChange={(e) => edit({ t: tFromEnd(e, o.width, len) }, ['From end'])}
        />
      </div>
      <small className="field-note">Or drag it along the wall in the plan.</small>
    </Group>
  );
}

/** The two names for the sides of a wall, kept apart when both rooms share a name. */
function sideNames(sides: { left: Room | null; right: Room | null }): Record<Hand, string> {
  const name = { left: sides.left?.name ?? 'Side A', right: sides.right?.name ?? 'Side B' };
  if (name.left === name.right) {
    name.left += ' A';
    name.right += ' B';
  }
  return name;
}

/** A door or window: type, look and size, which way it opens, where it sits. */
function OpeningFields({ o, wall }: { o: Opening; wall: Wall }) {
  const plan = useStore((s) => s.plan);
  const patch = useStore((s) => s.patch);
  const remove = useStore((s) => s.remove);
  const len = wallLen(wall);
  const { note, edit, flagged, reset } = useOpeningEdit(o, len);
  const levelPlan = planOfLevel(plan, levelIdOf(plan, wall));
  const facing = outwardFacing(levelPlan, wall.id, o.t);
  const sides = wallSides(levelPlan, wall.id, o.t);
  const blockers = doorSwingBlockers(levelPlan, o);
  const size: DimKey[] = ['Width', 'Height', 'Sill'];
  const handed = swings(o) || HANDED.includes(styleOf(o)); // which jamb the leaf hangs on or slides toward

  return (
    <HudPanel
      title={o.type === 'door' ? 'Door' : 'Window'}
      meta={
        <>
          <LevelTag plan={plan} entity={o} />
          {`wall ${len.toFixed(2)} m`}
        </>
      }
      onClose={closeInspector}
      className="inspector"
    >
      <Group label="Type">
        <Segmented
          label="Opening type"
          value={o.type}
          options={OPENING_TYPES}
          onChange={(type) => patch('opening', o.id, { type, style: undefined })}
        />
      </Group>
      <Group label="Look">
        <OpeningGallery
          undoable
          type={o.type}
          value={{
            width: o.width,
            height: o.height,
            sill: o.sill,
            style: o.style,
            color: o.color,
            tint: o.tint,
          }}
          onChange={(p) => edit(p, size)}
        >
          <div className="grid3">
            <NumField
              label="Width"
              unit="m"
              value={o.width}
              min={0.2}
              invalid={flagged('width')}
              onChange={(width) => edit({ width }, size)}
            />
            <NumField
              label="Height"
              unit="m"
              value={o.height}
              min={0.2}
              invalid={flagged('height')}
              onChange={(height) => edit({ height }, size)}
            />
            <NumField
              label="Sill"
              unit="m"
              value={o.sill}
              min={0}
              invalid={flagged('sill')}
              onChange={(sill) => edit({ sill }, size)}
            />
            <NumField
              label="Top"
              unit="m"
              value={o.sill + o.height}
              readOnly
              onChange={() => undefined}
            />
          </div>
          <small className={`field-note ${note ? 'warn' : ''}`} role="status">
            {note ??
              `Sill is the height of the bottom edge above the floor. Walls are ${WALL_H} m high: sill + height stays under that.`}
          </small>
          <button
            type="button"
            className="btn"
            onClick={reset}
            title="Back to this style's standard size"
          >
            Reset size
          </button>
        </OpeningGallery>
      </Group>
      {handed && (
        <OpensGroup
          o={o}
          sideName={sideNames(sides)}
          into={sides[o.swing ?? 'left']}
          blockers={blockers}
        />
      )}
      <PositionOnWall o={o} len={len} flagged={flagged} edit={edit} />
      {facing && (
        <div className="field">
          <MonoLabel>Faces</MonoLabel>
          <span
            style={{
              fontFamily: 'var(--font-label)',
              fontSize: 'var(--fs-sm)',
              fontVariantNumeric: 'tabular-nums lining-nums',
            }}
          >
            {facing.label} deg
          </span>
        </div>
      )}
      <button className="btn danger" onClick={() => remove('opening', o.id)}>
        <TrashIcon size={14} /> Remove
      </button>
    </HudPanel>
  );
}

export function OpeningPanel({ id }: { id: string }) {
  const plan = useStore((s) => s.plan);
  const o = plan.openings.find((x) => x.id === id);
  const wall = o && plan.walls.find((w) => w.id === o.wallId);
  if (!o || !wall) return null;
  return <OpeningFields o={o} wall={wall} />;
}
