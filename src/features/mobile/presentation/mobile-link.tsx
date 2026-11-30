'use client';
import { CheckIcon, CopyIcon } from '@phosphor-icons/react';
import { useId, useState } from 'react';
import { withBase } from '@/core/utils/base-path.utils';
import { copyText } from '@/core/utils/clipboard.utils';
import MonoLabel from '@/core/components/ui/mono-label';

/** The address that opens a mobile dashboard full screen (`/m/<id>`) on this server, with how to keep it on a phone's home screen. */
export const mobileLink = (id: number): string => `${location.origin}${withBase(`/m/${id}`)}`;

/** "Open it on your phone": the link, a Copy button that says what happened, and the Add to Home Screen steps. */
export default function MobileLink({ id }: { id: number }) {
  const field = useId();
  const [copied, setCopied] = useState<'yes' | 'no' | null>(null);
  const link = mobileLink(id);
  const copy = async () => setCopied((await copyText(link)) ? 'yes' : 'no');
  return (
    <div className="mc-link">
      <div className="field">
        <label htmlFor={field}>
          <MonoLabel>Link to this dashboard</MonoLabel>
        </label>
        <div className="mc-link-row">
          <input id={field} readOnly value={link} onFocus={(e) => e.currentTarget.select()} />
          <button type="button" className="btn primary" onClick={() => void copy()}>
            {copied === 'yes' ? (
              <CheckIcon size={14} aria-hidden />
            ) : (
              <CopyIcon size={14} aria-hidden />
            )}
            {copied === 'yes' ? 'Copied' : 'Copy'}
          </button>
        </div>
        <p className="hint" role="status">
          {copied === 'no'
            ? 'Copying did not work here. Select the link above and copy it by hand.'
            : '\u00a0'}
        </p>
      </div>
      <p className="hint">
        <b>On a phone:</b> open the link, then use Share (iPhone) or the browser menu (Android) and
        choose Add to Home Screen. It then opens like an app, full screen.
      </p>
      {/^(localhost|127\.|\[?::1)/.test(location.hostname) && (
        <p className="hint" role="note">
          {
            "This address only works on this computer. On your phone use this computer's name or IP address on your network instead of localhost."
          }
        </p>
      )}
    </div>
  );
}
