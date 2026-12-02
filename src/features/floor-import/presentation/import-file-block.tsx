'use client';
import { FileArrowUpIcon } from '@phosphor-icons/react';
import { useRef } from 'react';
import { Block } from '@/features/site/presentation/site-bits';
import { useFloorImportFile } from '@/features/floor-import/application/use-floor-import-file';

const ACCEPT =
  '.dxf,.svg,.geojson,.json,.png,.jpg,.jpeg,.webp,.gif,.heic,.heif,image/*,application/json';

/** "Import a drawing or scan": one file box for a CAD drawing, a scan from a phone, an outline from a map, or a picture. */
export default function ImportFileBlock() {
  const input = useRef<HTMLInputElement>(null);
  const { busy, message, choose } = useFloorImportFile();
  return (
    <Block title="Import a drawing or scan" name="import">
      <input
        ref={input}
        type="file"
        accept={ACCEPT}
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          void choose(f);
        }}
      />
      <p className="hint">
        Turn a measured file into walls, doors, windows and rooms. You see what would change before
        anything is added, and one undo takes it all back.
      </p>
      <button
        type="button"
        className="btn sp-wide primary"
        disabled={busy}
        onClick={() => input.current?.click()}
      >
        <FileArrowUpIcon size={16} aria-hidden /> {busy ? 'Reading the file...' : 'Choose a file'}
      </button>
      <ul className="fi-formats">
        <li>
          <b>DXF</b> from a CAD program (ASCII, lines and polylines)
        </li>
        <li>
          <b>SVG</b> drawn with lines or outlines
        </li>
        <li>
          <b>GeoJSON</b> building outlines from a map
        </li>
        <li>
          <b>RoomPlan JSON</b> from an iPhone or iPad LiDAR scan made with Apple RoomPlan
        </li>
        <li>
          <b>PNG, JPG, WebP, HEIC</b> pictures go under the plan to trace
        </li>
      </ul>
      <p className="field-note">
        PDF files cannot be opened (a browser cannot hand a PDF page to Doshy): export the page as a
        PNG or JPG, or the drawing as DXF or SVG. Other scanning apps: export DXF or SVG.
      </p>
      {message && (
        <p className="field-note warn" role="alert">
          {message}
        </p>
      )}
    </Block>
  );
}
