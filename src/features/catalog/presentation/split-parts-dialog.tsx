'use client';
import { useState } from 'react';
import PieceDialog from '@/core/components/ui/piece-dialog';
import { pieceScale } from '@/features/catalog/domain/split-piece.utils';
import type { CustomPiece } from '@/features/catalog/domain/custom-catalog.utils';
import {
  useSplitParts,
  type SplitSource,
  type SplitState,
} from '@/features/catalog/application/use-split-parts';
import type { PartsDetection } from '@/features/models/domain/model-parts.model';
import type { Template } from '@/features/models/domain/model-template.model';
import type { Item } from '@/features/plans/domain/plan.model';
import SplitPartsList from './split-parts-list';
import SplitPartsPreview, { PREVIEW_MAX_PARTS } from './split-parts-preview';
import './split-parts.css';

const ONE_SOLID = 'This model is one solid object, so there is nothing to split.';
const UNDO = 'Replaced. Press undo to get your piece back.';
const NATURAL = { x: 1, y: 1, z: 1 };

export type SplitPartsDialogProps =
  /** From My pieces or the inspector: makes new pieces (and, with `item`, can replace the placed piece). `onClose(kind)` asks to place the new piece. */
  | { mode: 'piece'; piece: CustomPiece; item?: Item; onClose: (placeKind?: string) => void }
  /** From the import form: the chosen parts come back as a .glb and nothing is made. */
  | {
      mode: 'import';
      tpl: Template;
      detection?: PartsDetection;
      onKeep: (glb: ArrayBuffer) => void;
      onClose: (placeKind?: string) => void;
    };

function Progress({
  value,
  label,
  onCancel,
}: {
  value: number;
  label: string;
  onCancel?: () => void;
}) {
  return (
    <div className="spt-wait" role="status">
      <span>{label}</span>
      <progress max={1} value={value} aria-label={label} />
      {onCancel && (
        <button type="button" className="btn" onClick={onCancel}>
          Cancel
        </button>
      )}
    </div>
  );
}

/** What the new pieces are: one with all the chosen parts, or one per part or per group of identical parts; and what the first is called. */
function Choice({ state }: { state: SplitState }) {
  const count = state.pieceCount;
  return (
    <fieldset className="spt-choice">
      <legend className="label">Result</legend>
      <label className="spt-check">
        <input
          type="radio"
          name="spt-result"
          checked={!state.separate}
          onChange={() => state.setSeparate(false)}
        />
        Keep the selected parts as one new piece
      </label>
      <label className="spt-check">
        <input
          type="radio"
          name="spt-result"
          checked={state.separate}
          onChange={() => state.setSeparate(true)}
        />
        Split into separate pieces
      </label>
      <label className="spt-check spt-sub">
        <input
          type="checkbox"
          checked={state.merge}
          disabled={!state.separate}
          onChange={(e) => state.setMerge(e.target.checked)}
        />
        Identical parts make one piece
      </label>
      <p className="field-note" role="status">
        {count
          ? `This makes ${count} new piece${count === 1 ? '' : 's'}.`
          : 'Choose at least one part.'}
      </p>
      <label className="field">
        <span className="label">Name</span>
        <input value={state.name} maxLength={40} onChange={(e) => state.setName(e.target.value)} />
      </label>
    </fieldset>
  );
}

function Done({ state, onClose }: { state: SplitState; onClose: (placeKind?: string) => void }) {
  const r = state.result;
  if (!r || r.problem !== undefined) return null;
  const [first] = r.pieces;
  return (
    <div className="pi-body">
      <p className="field-note ok" role="status">
        {r.replaced ? UNDO : `Added to My pieces: ${r.pieces.map((p) => p.name).join(', ')}.`}
      </p>
      <div className="pi-row">
        {!r.replaced && r.pieces.length === 1 && (
          <button type="button" className="btn primary" onClick={() => onClose(first.kind)}>
            Place it
          </button>
        )}
        <button type="button" className="btn" onClick={() => onClose()}>
          Done
        </button>
      </div>
    </div>
  );
}

/**
 * "Split parts": looks for the separate objects of a model (cancelable), lists them with a checkbox each, shows the choice in a small 3D view and makes
 * new My pieces pieces from it, or (opened from a placed piece) swaps the placed piece for the result in one undo step. The original is never changed.
 * In import mode it only hands back the chosen parts as a .glb.
 */
export default function SplitPartsDialog(props: SplitPartsDialogProps) {
  const source: SplitSource =
    props.mode === 'piece'
      ? { mode: 'piece', piece: props.piece, item: props.item }
      : { mode: 'import', tpl: props.tpl, detection: props.detection };
  const state = useSplitParts(source);
  const [ghost, setGhost] = useState(true);
  const [problem, setProblem] = useState<string | null>(null);
  const piece = props.mode === 'piece';
  const { phase, detection, busy, result, selected } = state;
  const close = () => {
    state.cancel();
    props.onClose();
  };
  const scale =
    props.mode === 'piece' && state.tpl ? pieceScale(props.piece, state.tpl.size) : NATURAL;
  const splittable = phase === 'ready' && !!detection && detection.parts.length > 1;
  const none = selected.size === 0;
  const placed = props.mode === 'piece' ? props.item : undefined;

  const keep = async () => {
    if (props.mode !== 'import') return;
    const out = await state.keep();
    if (typeof out === 'string') setProblem(out);
    else props.onKeep(out);
  };

  const body = () => {
    if (result && !result.problem) return <Done state={state} onClose={props.onClose} />;
    if (phase === 'failed')
      return (
        <p className="field-note warn" role="alert">
          {state.problem}
        </p>
      );
    if (phase === 'loading') return <Progress value={0} label="Opening the model..." />;
    if (phase === 'detecting')
      return <Progress value={state.progress} label="Looking for parts..." onCancel={close} />;
    if (!detection || detection.parts.length < 2)
      return (
        <p className="field-note" role="status">
          {detection?.reason ?? ONE_SOLID}
        </p>
      );
    return (
      <div className="spt-cols">
        <div className="spt-view">
          {state.parts.length > PREVIEW_MAX_PARTS || !state.tpl ? (
            <p className="field-note">
              This model has too many parts to preview here. The list works as usual.
            </p>
          ) : (
            <SplitPartsPreview
              tpl={state.tpl}
              detection={detection}
              selected={selected}
              focus={state.focus}
              ghost={ghost}
              onTap={(id) => state.toggle([id])}
              onFocus={state.setFocus}
            />
          )}
          <label className="spt-check spt-ghost">
            <input type="checkbox" checked={ghost} onChange={(e) => setGhost(e.target.checked)} />
            Show the others faintly
          </label>
        </div>
        <div className="spt-side">
          <SplitPartsList state={state} scale={scale} />
          {piece && <Choice state={state} />}
          {state.limits.map((t) => (
            <p key={t} className="field-note">
              {t}
            </p>
          ))}
          {detection.coarse && (
            <p className="field-note">
              This model is big, so very small gaps between parts may have been missed.
            </p>
          )}
          {(problem ?? result?.problem) && (
            <p className="field-note warn" role="alert">
              {problem ?? result?.problem}
            </p>
          )}
        </div>
      </div>
    );
  };

  const finished = !!result && !result.problem;
  return (
    <PieceDialog title="Split parts" onClose={close}>
      <div className="pi-body spt-body">{body()}</div>
      {splittable && !finished && (
        <footer className="pb-foot">
          <span className="field-note" role="status">
            {busy ? `${busy.label} (${Math.round(busy.f * 100)}%)` : ''}
          </span>
          <button type="button" className="btn" onClick={close}>
            Cancel
          </button>
          {props.mode === 'import' ? (
            <button
              type="button"
              className="btn primary"
              disabled={none || !!busy}
              onClick={() => void keep()}
            >
              Use these parts
            </button>
          ) : placed ? (
            <>
              <button
                type="button"
                className="btn"
                disabled={none || !!busy}
                onClick={() => void state.save(false)}
              >
                Add as a new piece only
              </button>
              <button
                type="button"
                className="btn primary"
                disabled={none || !!busy || state.pieceCount !== 1}
                title={state.pieceCount > 1 ? 'Replacing needs a single new piece' : undefined}
                onClick={() => void state.save(true)}
              >
                Replace this piece
              </button>
            </>
          ) : (
            <button
              type="button"
              className="btn primary"
              disabled={none || !!busy}
              onClick={() => void state.save(false)}
            >
              Add to My pieces
            </button>
          )}
        </footer>
      )}
    </PieceDialog>
  );
}
