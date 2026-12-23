'use client';
import {
  ArrowLineDownIcon,
  ArrowLineUpIcon,
  DownloadSimpleIcon,
  PlusIcon,
} from '@phosphor-icons/react';
import type { Item } from '@/features/plans/domain/plan.model';
import { useRackUi } from '@/features/racks/application/rack-ui.store';
import { rackEdit } from '@/features/racks/application/use-rack-edit';
import type { Face } from '@/features/racks/domain/rack-fit.utils';
import { compactRack } from '@/features/racks/domain/rack-ops.utils';

type Props = {
  rack: Item;
  face: Face;
  /** Pieces on the face that is not shown. */
  other: number;
  editable: boolean;
  onAdd: () => void;
  onImport: () => void;
  say: (text: string, undo?: boolean) => void;
};

/** The rack's actions: Add equipment, Import from Home Assistant, the front and rear toggle, and Close gaps (pieces keep their order and slide down or up). */
export default function RackPanelTools({
  rack,
  face,
  other,
  editable,
  onAdd,
  onImport,
  say,
}: Props) {
  const close = (dir: 'down' | 'up') => {
    const ok = rackEdit((p) => compactRack(p, rack.id, face, dir));
    say(
      ok
        ? `Gaps closed ${dir === 'down' ? 'toward the bottom' : 'toward the top'}.`
        : 'There are no gaps to close.',
      ok,
    );
  };
  const rear = face === 'rear';
  return (
    <div className="rkp-tools" role="toolbar" aria-label="Rack actions">
      <button type="button" className="btn primary" disabled={!editable} onClick={onAdd}>
        <PlusIcon size={14} aria-hidden /> Add equipment
      </button>
      <button type="button" className="btn" disabled={!editable} onClick={onImport}>
        <DownloadSimpleIcon size={14} aria-hidden /> Import from Home Assistant
      </button>
      <button
        type="button"
        className="btn"
        aria-pressed={rear}
        data-tip={rear ? 'Show the front' : 'Show the rear'}
        onClick={() => useRackUi.getState().setFace(rear ? 'front' : 'rear')}
      >
        Rear view{rear ? '' : other > 0 ? ` (${other})` : ''}
      </button>
      <details className="rkp-tidy">
        <summary className="btn">Tidy</summary>
        <div className="rk-btns">
          <button type="button" className="btn" disabled={!editable} onClick={() => close('down')}>
            <ArrowLineDownIcon size={14} aria-hidden /> Close gaps down
          </button>
          <button type="button" className="btn" disabled={!editable} onClick={() => close('up')}>
            <ArrowLineUpIcon size={14} aria-hidden /> Close gaps up
          </button>
        </div>
      </details>
    </div>
  );
}
