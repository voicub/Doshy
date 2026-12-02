'use client';
import MonoLabel from '@/core/components/ui/mono-label';
import { Block, Switch } from '@/features/site/presentation/site-bits';
import { useFloorImport } from '@/features/floor-import/application/floor-import.store';
import type { ImportDiff, ImportMode } from '@/features/floor-import/domain/import-plan.utils';
import { lenText } from '@/features/trace/domain/trace-distance.utils';

const MODES: { id: ImportMode; title: string; text: string }[] = [
  {
    id: 'level',
    title: 'Add as a new floor',
    text: 'A new floor on top. Nothing on your plan changes.',
  },
  {
    id: 'replace',
    title: 'Replace the walls of this floor',
    text: 'This floor gets the measured walls, doors and windows. Furniture stays where it is.',
  },
  {
    id: 'snap',
    title: 'Snap my walls to it',
    text: 'Your walls move onto the measured lines. Furniture does not move.',
  },
];

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

const sentence = (d: ImportDiff): string[] => {
  const adds = [
    d.addWalls.length && plural(d.addWalls.length, 'wall'),
    d.addOpenings && plural(d.addOpenings, 'door or window', 'doors and windows'),
    d.addRooms && plural(d.addRooms, 'room'),
    d.addItems && plural(d.addItems, 'piece of furniture', 'pieces of furniture'),
  ].filter(Boolean);
  const gone = [
    d.removeWalls.length && plural(d.removeWalls.length, 'wall'),
    d.removeOpenings && plural(d.removeOpenings, 'door or window', 'doors and windows'),
    d.removeRooms && plural(d.removeRooms, 'room'),
  ].filter(Boolean);
  return [
    adds.length ? `Adds ${adds.join(', ')}.` : '',
    gone.length ? `Takes off ${gone.join(', ')}.` : '',
    d.moves.length ? `Moves ${plural(d.moves.length, 'wall')}.` : '',
  ].filter(Boolean);
};

/** What to do with the drawing, the choices that go with it, and the list of what changes. */
export default function ImportMode({
  diff,
  hasFurniture,
}: {
  diff: ImportDiff;
  hasFurniture: boolean;
}) {
  const o = useFloorImport((s) => s.options);
  const hover = useFloorImport((s) => s.hoverMove);
  const set = useFloorImport.getState().setOptions;
  const hoverMove = useFloorImport.getState().setHoverMove;
  return (
    <>
      <Block title="What to do with it" name="mode">
        <div className="fi-modes" role="radiogroup" aria-label="What to do with the drawing">
          {MODES.map((m) => (
            <label key={m.id} className={`fi-mode ${o.mode === m.id ? 'on' : ''}`}>
              <input
                type="radio"
                name="fi-mode"
                checked={o.mode === m.id}
                onChange={() => set({ mode: m.id })}
              />
              <span>
                <b>{m.title}</b>
                <small>{m.text}</small>
              </span>
            </label>
          ))}
        </div>
        {o.mode !== 'snap' && (
          <>
            <Switch
              on={o.openings}
              label="Doors and windows"
              onChange={(openings) => set({ openings })}
            />
            <Switch
              on={o.rooms}
              label="Rooms from closed walls"
              onChange={(rooms) => set({ rooms })}
            />
            {hasFurniture && (
              <Switch
                on={o.objects}
                label="Furniture from the scan"
                onChange={(objects) => set({ objects })}
              />
            )}
          </>
        )}
        {o.mode === 'snap' && (
          <>
            <label className="field">
              <MonoLabel>Move a wall at most {Math.round(o.tol * 100)} cm</MonoLabel>
              <input
                type="range"
                min={5}
                max={100}
                step={5}
                value={Math.round(o.tol * 100)}
                aria-label="Furthest a wall may move, in centimetres"
                onChange={(e) => set({ tol: +e.target.value / 100 })}
              />
            </label>
            <Switch
              on={o.addMissing}
              label="Also add walls you do not have yet"
              onChange={(addMissing) => set({ addMissing })}
            />
          </>
        )}
      </Block>
      <Block title="What changes" name="diff">
        {sentence(diff).map((t) => (
          <p key={t} className="sp-status" role="status">
            {t}
          </p>
        ))}
        {diff.moves.length > 0 && (
          <ul className="fi-moves" aria-label="Walls that move">
            {diff.moves.slice(0, 60).map((m, i) => (
              <li key={m.id}>
                <button
                  type="button"
                  className={hover === m.id ? 'on' : ''}
                  onPointerEnter={() => hoverMove(m.id)}
                  onPointerLeave={() => hoverMove(null)}
                  onFocus={() => hoverMove(m.id)}
                  onBlur={() => hoverMove(null)}
                >
                  <span>
                    Wall {i + 1} ({lenText(Math.hypot(m.to.b.x - m.to.a.x, m.to.b.y - m.to.a.y))})
                  </span>
                  <b>{Math.round(m.shift * 100)} cm</b>
                </button>
              </li>
            ))}
          </ul>
        )}
        {diff.moves.length > 60 && (
          <p className="field-note">The first 60 of {diff.moves.length} moves are listed.</p>
        )}
        {diff.notes.map((n) => (
          <p key={n} className="field-note" role="status">
            {n}
          </p>
        ))}
      </Block>
    </>
  );
}
