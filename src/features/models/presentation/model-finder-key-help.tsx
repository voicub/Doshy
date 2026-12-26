'use client';
import { sourceInfo } from '@/features/models/domain/model-source-info.utils';
import type { ModelSourceId } from '@/features/models/domain/model-source.model';

type Props = {
  source: ModelSourceId;
  checking: boolean;
  onCheck: () => void;
  /** Steps shown at once (this library was chosen, or a download just asked for the key); otherwise one line the owner can open. */
  open: boolean;
};

/**
 * The "Add a key" panel of a library that needs the owner's own free key or token: why, where to get it, the steps and where it goes. The key stays
 * on this computer's server and is never sent to the browser: this page only learns, from "Check again", whether it works.
 */
export default function ModelFinderKeyHelp({ source, checking, onCheck, open }: Props) {
  const { label, key } = sourceInfo(source);
  if (!key) return null;
  const searchIsFree = source === 'sketchfab'; // Sketchfab searches without the token; Poly Pizza needs its key for everything
  const word = searchIsFree ? 'token' : 'key';
  return (
    <section className="mf-token" aria-label={`Add a ${word} for ${label}`}>
      <details open={open}>
        <summary>
          {label} needs a free {word} {searchIsFree ? 'to download' : 'to search and download'} (
          {key.steps.length} steps)
        </summary>
        <p>
          {searchIsFree ? 'Searching works without it. ' : ''}Get it at{' '}
          <a href={key.getUrl} target="_blank" rel="noopener noreferrer">
            {key.getLabel}
          </a>
          .
        </p>
        <ol>
          {key.steps.map((s) => (
            <li key={s}>{s}</li>
          ))}
        </ol>
        <code className="mf-envline">{`${key.env}=paste-your-${word}-here`}</code>
        <button type="button" className="btn primary" disabled={checking} onClick={onCheck}>
          Check again
        </button>
        <p className="field-note">
          The {word} stays on this computer&rsquo;s server and is never sent to the browser.
        </p>
      </details>
    </section>
  );
}
