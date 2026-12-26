'use client';
import { UploadSimpleIcon } from '@phosphor-icons/react';
import { useMemo, useState } from 'react';
import type { ModelFinder } from '@/features/models/application/use-model-finder';
import { filesOfDrop, pickedFilesOf, type PickedFile } from '@/core/utils/picked-files.utils';
import {
  emptyFileCredit,
  fileProblem,
  isOwnFile,
  nameFromFile,
} from '@/features/models/domain/model-file-credit.utils';
import { MAX_LOCAL_BYTES, planModelFiles } from '@/features/models/domain/model-file.utils';
import { LICENSE_LABELS, OWN_FILE_LABEL } from '@/features/models/domain/model-license.utils';
import type { FileCredit } from '@/features/models/domain/model-source.model';
import { MAX_RESOURCE_BYTES } from '@/features/models/domain/resources.constants';
import { LICENCES } from './model-finder-link';

const OWN = 'own';
const mb = (n: number) => Math.max(1, Math.round(n / 1024 / 1024));
const sizeText = (n: number) =>
  n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${mb(n)} MB`;
const FILE_ACCEPT =
  '.glb,.gltf,.zip,.bin,.png,.jpg,.jpeg,.webp,model/gltf-binary,model/gltf+json,application/zip';

/** A hidden folder input: `webkitdirectory` is not in the DOM types, so it is set on the element. */
const folderInput = (el: HTMLInputElement | null) => el?.setAttribute('webkitdirectory', '');

type Props = { finder: ModelFinder; initialFiles?: readonly PickedFile[] };

/**
 * "From my computer": choose or drop a .glb, a .gltf with its .bin and pictures (selected together, or a whole folder) or a .zip, say whose it is (the
 * default is your own file) and tick that you may use it. The import is the same as for a link: checked and cleaned on the server, shrunk here, then the
 * same model any library gives. Nothing is sent before Import.
 */
export default function ModelFinderFile({ finder, initialFiles = [] }: Props) {
  const [files, setFiles] = useState<readonly PickedFile[]>(initialFiles);
  const [credit, setCredit] = useState<FileCredit>(() => {
    const plan = planModelFiles(
      initialFiles.map(({ file, path }) => ({ name: file.name, path, size: file.size })),
    );
    return emptyFileCredit('error' in plan ? '' : nameFromFile(plan.main.name));
  });
  const [over, setOver] = useState(false);
  const set = (patch: Partial<FileCredit>) => setCredit((c) => ({ ...c, ...patch }));
  const plan = useMemo(
    () =>
      planModelFiles(files.map(({ file, path }) => ({ name: file.name, path, size: file.size }))),
    [files],
  );
  const own = isOwnFile(credit);
  const problem = files.length === 0 ? null : 'error' in plan ? plan.error : fileProblem(credit);
  const ready =
    files.length > 0 && !('error' in plan) && fileProblem(credit) === null && !finder.importing;

  const choose = (list: readonly PickedFile[]) => {
    if (!list.length) return;
    setFiles(list);
    const next = planModelFiles(
      list.map(({ file, path }) => ({ name: file.name, path, size: file.size })),
    );
    if (!('error' in next)) set({ name: nameFromFile(next.main.name) });
  };
  const setLicence = (v: string) => {
    if (v === OWN) return set({ license: 'other', licenseLabel: OWN_FILE_LABEL });
    const slug = LICENCES.find((l) => l.id === v)?.id ?? 'other';
    set({ license: slug, licenseLabel: slug === 'other' ? '' : LICENSE_LABELS[slug] });
  };
  const summary =
    files.length === 0 || 'error' in plan
      ? null
      : `${plan.main.name} (${sizeText(plan.main.size)})${plan.extras.length ? ` with ${plan.extras.length} more file${plan.extras.length === 1 ? '' : 's'}` : ''}`;

  return (
    <form
      className="mf-link mf-file"
      onSubmit={(e) => {
        e.preventDefault();
        if (ready) void finder.importFiles(files, credit);
      }}
    >
      <label
        className={`pi-drop${over ? ' over' : ''}`}
        data-model-drop="own"
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          void filesOfDrop(e.dataTransfer).then(choose);
        }}
      >
        <UploadSimpleIcon size={26} />
        <strong>{summary ?? 'Choose a 3D model file'}</strong>
        <span>
          A .glb, a .gltf (select its .bin and pictures together, or choose the folder) or a .zip.
          Drop it here or click to browse. Up to {mb(MAX_LOCAL_BYTES)} MB.
        </span>
        <input
          type="file"
          multiple
          accept={FILE_ACCEPT}
          disabled={finder.importing}
          onChange={(e) => {
            const picked = e.target.files ? pickedFilesOf(e.target.files) : [];
            e.target.value = '';
            choose(picked);
          }}
        />
      </label>
      <label className="btn mf-folder">
        Choose a folder
        <input
          ref={folderInput}
          type="file"
          hidden
          disabled={finder.importing}
          onChange={(e) => {
            const picked = e.target.files ? pickedFilesOf(e.target.files) : [];
            e.target.value = '';
            choose(picked);
          }}
        />
      </label>
      <p className="field-note">
        It is checked on your Doshy server, shrunk to the detail below (kept models are at most{' '}
        {mb(MAX_RESOURCE_BYTES)} MB), stored in your Doshy database and included in Backup and move.
      </p>
      <div className="mf-opts">
        <label className="field">
          <span className="label">Model name</span>
          <input
            value={credit.name}
            maxLength={80}
            onChange={(e) => set({ name: e.target.value })}
          />
        </label>
        <label className="field">
          <span className="label">{own ? 'Made by (optional)' : 'Made by'}</span>
          <input
            value={credit.author}
            maxLength={80}
            onChange={(e) => set({ author: e.target.value })}
          />
        </label>
        <label className="field">
          <span className="label">Licence</span>
          <select value={own ? OWN : credit.license} onChange={(e) => setLicence(e.target.value)}>
            <option value={OWN}>{OWN_FILE_LABEL}</option>
            {LICENCES.map((l) => (
              <option key={l.id} value={l.id}>
                {l.label}
              </option>
            ))}
          </select>
        </label>
        {credit.license === 'other' && !own && (
          <label className="field">
            <span className="label">Licence in a few words (required)</span>
            <input
              value={credit.licenseLabel}
              maxLength={60}
              onChange={(e) => set({ licenseLabel: e.target.value })}
            />
          </label>
        )}
        {!own && (
          <>
            <label className="field">
              <span className="label">Author link (optional)</span>
              <input
                type="url"
                value={credit.authorUrl}
                placeholder="https://"
                onChange={(e) => set({ authorUrl: e.target.value })}
              />
            </label>
            <label className="field">
              <span className="label">Where it came from (optional)</span>
              <input
                type="url"
                value={credit.sourceUrl}
                placeholder="https://"
                onChange={(e) => set({ sourceUrl: e.target.value })}
              />
            </label>
          </>
        )}
      </div>
      <label className="mf-check">
        <input
          type="checkbox"
          checked={credit.confirmed}
          onChange={(e) => set({ confirmed: e.target.checked })}
        />
        I may use this file
      </label>
      {problem && (
        <p className="field-note warn" role="alert">
          {problem}
        </p>
      )}
      <button type="submit" className="btn primary" disabled={!ready}>
        Import
      </button>
    </form>
  );
}
