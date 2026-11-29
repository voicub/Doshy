'use client';
import { CameraIcon, ImageIcon } from '@phosphor-icons/react';
import type { ChangeEvent } from 'react';

/** The first step of the floor photo dialog: choose or take a photo. */
export default function FloorPhotoPick({
  onChoose,
}: {
  onChoose: (e: ChangeEvent<HTMLInputElement>) => void;
}) {
  return (
    <>
      <p className="hint">
        Take or choose a photo of your real floor. The best ones are taken from straight above, in
        even light, with only floor in the picture: no rugs, furniture or skirting.
      </p>
      <div className="fpm-actions">
        <label className="btn primary fpm-file">
          <ImageIcon size={16} aria-hidden /> Choose a photo
          <input type="file" accept="image/*" hidden onChange={onChoose} />
        </label>
        <label className="btn fpm-file">
          <CameraIcon size={16} aria-hidden /> Take a photo
          <input type="file" accept="image/*" capture="environment" hidden onChange={onChoose} />
        </label>
      </div>
      <small className="field-note">
        The photo stays on your server. Only the small square you pick is kept.
      </small>
    </>
  );
}
