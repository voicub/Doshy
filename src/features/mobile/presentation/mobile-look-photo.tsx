'use client';
import { ImageIcon, TrashIcon } from '@phosphor-icons/react';
import { useId, useState } from 'react';
import { errorMessage } from '@/core/utils/guards.utils';
import { putResource } from '@/core/services/db/db-resources.utils';

/** The longest side of the stored picture: a phone screen is under 1300 px tall, and the file stays small (a wall tablet or a Pi has to load it). */
const MAX_EDGE = 1600;
const QUALITY = 0.82;

const newPhotoId = (): string => `mbg-${Math.random().toString(36).slice(2, 12)}`;

/** The picture scaled down to `MAX_EDGE` and saved as a JPEG (a camera photo of 6 MB becomes a few hundred KB). */
async function shrink(file: File): Promise<Blob> {
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, MAX_EDGE / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bmp.width * k));
  canvas.height = Math.max(1, Math.round(bmp.height * k));
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('This browser cannot read the picture.');
  ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  bmp.close();
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('The picture could not be saved.'))),
      'image/jpeg',
      QUALITY,
    ),
  );
}

/**
 * Your own picture as the page background: it is scaled down in the browser, kept by the server (as an image resource) and only its id goes in the look. Nothing leaves
 * the home server.
 */
export default function MobileLookPhoto({
  photo,
  onPick,
  onClear,
}: {
  photo: string | null;
  /** the new picture's resource id */
  onPick: (id: string) => void;
  onClear: () => void;
}) {
  const input = useId();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const upload = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    setProblem('');
    try {
      const blob = await shrink(file);
      const id = newPhotoId();
      await putResource(
        { id, kind: 'image', mime: 'image/jpeg', name: file.name.slice(0, 80) },
        blob,
      );
      onPick(id);
    } catch (e) {
      setProblem(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="ml-photo">
      <input
        id={input}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => {
          void upload(e.target.files?.[0]);
          e.target.value = '';
        }}
      />
      <label htmlFor={input} className="btn" aria-disabled={busy}>
        <ImageIcon size={14} aria-hidden />
        {busy ? 'Saving the picture...' : photo ? 'Choose another picture' : 'Choose a picture'}
      </label>
      {photo && (
        <button type="button" className="btn" onClick={onClear}>
          <TrashIcon size={14} aria-hidden />
          Remove the picture
        </button>
      )}
      {problem && (
        <small className="field-note" role="alert">
          {problem}
        </small>
      )}
      <small className="field-note">
        A busy picture can make text hard to read: use "How strong" to fade it. Your picture stays
        on your own server.
      </small>
    </div>
  );
}
