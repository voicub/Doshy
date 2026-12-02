'use client';
import { CheckIcon, XIcon } from '@phosphor-icons/react';
import { useState } from 'react';
import { Block } from '@/features/site/presentation/site-bits';
import { useStore } from '@/features/plans/application/plans.store';
import { activeLevelId, onLevel } from '@/features/plans/domain/levels.utils';
import { applyImport } from '@/features/floor-import/application/apply-import.service';
import { useFloorImport } from '@/features/floor-import/application/floor-import.store';
import { useImportPreview } from '@/features/floor-import/application/import-preview.selectors';
import ImportMode from './import-mode';
import ImportSize from './import-size';
import './floor-import.css';

/**
 * The review step after a drawing is read: what was found, the size and position, what to do with it and what would change, with the preview drawn on the plan
 * (src/features/floor-import/presentation/floor-import-layer.tsx). Nothing reaches the plan until "Add to my plan"; that is one undo step.
 */
export default function ImportReview() {
  const name = useFloorImport((s) => s.name);
  const parsed = useFloorImport((s) => s.parsed);
  const preview = useImportPreview();
  const walls = useStore((s) => onLevel(s.plan, activeLevelId(s)).walls.length);
  const [done, setDone] = useState<string | null>(null);
  if (!parsed || !preview) return done ? <Done text={done} /> : null;
  const found = preview.placed;
  const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
  const summary = `Found ${[
    count(found.walls.length, 'wall', 'walls'),
    count(found.openings.length, 'door or window', 'doors and windows'),
    count(found.rooms.length, 'named room', 'named rooms'),
    count(found.objects.length, 'piece of furniture', 'pieces of furniture'),
  ].join(', ')}.`;
  const notes = [...parsed.notes, ...preview.tidy.notes];
  const apply = () => {
    const d = preview.result.diff;
    if (applyImport())
      setDone(
        `Done: ${d.addWalls.length} walls added, ${d.moves.length} moved. Undo takes it all back.`,
      );
  };
  const nothing = !preview.result.diff.addWalls.length && !preview.result.diff.moves.length;
  return (
    <>
      <Block title="Review the drawing" name="review">
        <p className="sp-status">
          {name}
          <small>{summary}</small>
        </p>
        {notes.map((n) => (
          <p key={n} className="field-note" role="status">
            {n}
          </p>
        ))}
      </Block>
      <ImportSize walls={walls} />
      <ImportMode diff={preview.result.diff} hasFurniture={found.objects.length > 0} />
      <Block title="Add it" name="apply">
        <button type="button" className="btn sp-wide primary" disabled={nothing} onClick={apply}>
          <CheckIcon size={16} aria-hidden /> Add to my plan
        </button>
        <button
          type="button"
          className="btn sp-wide"
          onClick={() => useFloorImport.getState().clear()}
        >
          <XIcon size={16} aria-hidden /> Cancel
        </button>
        <p className="field-note">One undo step takes the whole import back.</p>
      </Block>
    </>
  );
}

function Done({ text }: { text: string }) {
  return (
    <Block title="Imported" name="review">
      <p className="field-note ok" role="status">
        {text}
      </p>
    </Block>
  );
}
