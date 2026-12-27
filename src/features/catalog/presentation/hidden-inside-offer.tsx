'use client';
import { useHiddenInside } from '@/features/catalog/application/use-hidden-inside';
import type { Template } from '@/features/models/domain/model-template.model';

const count = (n: number) => n.toLocaleString('en-US');

/**
 * In the import form: when the model just read has parts that cannot be seen from outside (the drawer boxes and screws inside a closed cabinet), a box, off by default,
 * says how many triangles they cost and takes them out when ticked. The model is optimised again without them and the form reads the new file, like Split parts.
 */
export default function HiddenInsideOffer({
  tpl,
  onKeep,
}: {
  tpl: Template;
  /** The model without its hidden parts, as a .glb (the form reads it again). */
  onKeep: (glb: ArrayBuffer) => void;
}) {
  const { report, busy, done, error, remove } = useHiddenInside(tpl, onKeep);
  if (done === null && (!report || report.removed === 0)) return null;
  return (
    <div className="field" role="group" aria-label="Hidden parts">
      <label className="pi-check">
        <input
          type="checkbox"
          checked={done !== null}
          disabled={busy || done !== null}
          onChange={(e) => e.target.checked && void remove()}
        />{' '}
        Remove hidden inside parts
      </label>
      <p className="field-note">
        Takes out parts that sit fully inside the model, such as drawer boxes and screws, and cannot
        be seen from outside.{' '}
        {done !== null
          ? `Removed ${count(done)} triangles you cannot see.`
          : `Removes ${count(report?.removed ?? 0)} triangles you cannot see.`}
      </p>
      {busy && (
        <p className="field-note" role="status">
          Removing the hidden parts...
        </p>
      )}
      {error && (
        <p className="field-note warn" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
