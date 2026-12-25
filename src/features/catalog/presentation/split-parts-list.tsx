'use client';
import { useEffect, useRef } from 'react';
import { splitSummary } from '@/features/catalog/domain/split-piece.utils';
import type { SplitRow, SplitState } from '@/features/catalog/application/use-split-parts';

const cm = (m: number) => Math.round(m * 100);

type Scale = { x: number; y: number; z: number };

/** One row: a part, or a group of identical parts with how many there are. A group is ticked when all its parts are, "mixed" when some are. */
function Row({ row, state, scale }: { row: SplitRow; state: SplitState; scale: Scale }) {
  const box = useRef<HTMLInputElement>(null);
  const [rep] = row.parts;
  const ids = row.parts.map((p) => p.id);
  const ticked = ids.filter((id) => state.selected.has(id)).length;
  useEffect(() => {
    if (box.current) box.current.indeterminate = ticked > 0 && ticked < ids.length;
  }, [ticked, ids.length]);
  const { x, y, z } = rep.size;
  return (
    <li
      className={`spt-row${state.focus && ids.includes(state.focus) ? ' on' : ''}`}
      onPointerEnter={() => state.setFocus(rep.id)}
    >
      <label className="spt-pick" onFocus={() => state.setFocus(rep.id)}>
        <input
          ref={box}
          type="checkbox"
          checked={ticked === ids.length}
          onChange={() => state.toggle(ids)}
        />
        <span className="spt-name">
          {rep.name}
          {row.count > 1 && <b className="spt-count">{`x${row.count}`}</b>}
        </span>
        <span className="spt-meta">
          {`${rep.triangles.toLocaleString('en-US')} triangles, ${cm(x * scale.x)} x ${cm(z * scale.z)} x ${cm(y * scale.y)} cm`}
        </span>
      </label>
      <button
        type="button"
        className="btn spt-only"
        onClick={() => state.only(rep.id)}
        aria-label={`Only ${rep.name}`}
      >
        Only this one
      </button>
    </li>
  );
}

/**
 * The parts of the model as a list with the tools above it: select all, none, invert, select similar (from the part the owner is on) and
 * "Group by identical parts". `scale` is the owner's size over the model's own, so the sizes shown are the sizes the pieces will have.
 */
export default function SplitPartsList({ state, scale }: { state: SplitState; scale: Scale }) {
  const { parts, selected } = state;
  return (
    <div className="spt-list-box">
      <div className="spt-tools" role="toolbar" aria-label="Choose parts">
        <button type="button" className="btn" onClick={state.all}>
          Select all
        </button>
        <button type="button" className="btn" onClick={state.none}>
          None
        </button>
        <button type="button" className="btn" onClick={state.invert}>
          Invert
        </button>
        <button
          type="button"
          className="btn"
          onClick={state.similar}
          disabled={!state.canSimilar}
          title="Select the parts that are the same shape as the one you are on"
        >
          Select similar
        </button>
      </div>
      <label className="spt-check">
        <input
          type="checkbox"
          checked={state.grouped}
          onChange={(e) => state.setGrouped(e.target.checked)}
        />
        Group by identical parts
      </label>
      <ul className="spt-list" aria-label="Parts of the model">
        {state.rows.map((row) => (
          <Row key={row.group} row={row} state={state} scale={scale} />
        ))}
      </ul>
      <p className="field-note" role="status">
        {splitSummary(
          parts.length,
          parts.filter((p) => selected.has(p.id)).length,
          state.triangles,
        )}
      </p>
    </div>
  );
}
