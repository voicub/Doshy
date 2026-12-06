'use client';
import { ImageSquareIcon } from '@phosphor-icons/react';
import { useState } from 'react';
import ErrorState from '@/core/components/ui/error-state';
import type { Trace } from '@/features/plans/domain/design-types.model';
import { PDF_MESSAGE } from '@/features/trace/domain/trace-upload.utils';
import { Block } from '@/features/site/presentation/site-bits';
import { traceUrl } from '@/features/trace/domain/trace-url.utils';
import type { Importer } from '@/features/trace/application/use-trace-import';

/** The one hidden file input of an importer: render it once. */
export const PickInput = ({ i }: { i: Importer }) => (
  <input
    ref={i.inputRef}
    type="file"
    accept="image/*,.heic,.heif"
    hidden
    onChange={(e) => {
      const f = e.target.files?.[0];
      e.target.value = '';
      i.choose(f);
    }}
  />
);

const Status = ({ i }: { i: Importer }) => (
  <>
    {i.busy && (
      <p className="field-note" role="status">
        Preparing the picture...
      </p>
    )}
    {i.message && (
      <p className="field-note warn" role="alert">
        {i.message}
      </p>
    )}
  </>
);

/** The first step, before there is a picture: choose one. */
export function PickBlock({ i }: { i: Importer }) {
  return (
    <Block title="Choose a picture" name="pick">
      <p className="hint">
        Put a photo, scan or drawing of a floor plan under your plan, set its size, then trace the
        walls over it.
      </p>
      <button
        type="button"
        className={`tr-drop ${i.over ? 'over' : ''}`}
        disabled={i.busy}
        onClick={i.browse}
      >
        <ImageSquareIcon size={28} aria-hidden />
        <span>{i.busy ? 'Preparing the picture...' : 'Choose a picture, or drop one here'}</span>
        <small>
          PNG, JPG, WebP, GIF, SVG or HEIC (if your browser opens it). On a phone you can take a
          photo.
        </small>
      </button>
      <p className="field-note">{PDF_MESSAGE}</p>
      {i.message && (
        <p className="field-note warn" role="alert">
          {i.message}
        </p>
      )}
    </Block>
  );
}

/** Once there is a picture: how it looks, and choosing another. */
export function PictureBlock({ t, i }: { t: Trace; i: Importer }) {
  const [attempt, setAttempt] = useState(0);
  const [missing, setMissing] = useState(false);
  return (
    <Block title="Picture" name="picture">
      <div className="tr-pic">
        {missing ? (
          <ErrorState
            title="The picture did not load"
            text="The server could not send the picture."
            still="Your plan and walls are unchanged. You can choose the picture again."
            onRetry={() => {
              setMissing(false);
              setAttempt((n) => n + 1);
            }}
          />
        ) : (
          <img
            key={attempt}
            onError={() => setMissing(true)}
            className="tr-thumb"
            src={traceUrl(t.resourceId)}
            alt="The floor plan picture"
            draggable={false}
          />
        )}
        <p className="field-note">
          {t.w} x {t.h} px. A copy is kept on the server, so the plan keeps its picture.
        </p>
      </div>
      <button type="button" className="btn sp-wide" disabled={i.busy} onClick={i.browse}>
        Choose another picture
      </button>
      <Status i={i} />
    </Block>
  );
}
