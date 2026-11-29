'use client';
import { CheckIcon, ClipboardTextIcon, CopyIcon } from '@phosphor-icons/react';
import { useId, useState } from 'react';
import {
  MAX_LOOK_BYTES,
  lookFromJson,
  lookToJson,
} from '@/features/mobile/domain/mobile-look.model';
import type { LookCtl } from '@/features/mobile/application/use-look-ctl';

/**
 * Take a look to another dashboard or another home: the look as text to copy, and a box to paste one into. A pasted look goes through the same cleaner as every saved look
 * (unknown things are dropped, numbers clamped), so a broken or hand-edited text can never break the page.
 */
export default function MobileLookShare({ ctl }: { ctl: LookCtl }) {
  const box = useId();
  const [text, setText] = useState('');
  const [note, setNote] = useState('');
  const [copied, setCopied] = useState(false);
  const mine = lookToJson(ctl.look ?? { preset: ctl.spec.preset });
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(mine);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setNote('Copying is blocked here. Select the text above and copy it by hand.');
    }
  };
  const paste = () => {
    const look = lookFromJson(text);
    if (!look) return setNote('That is not a look. Paste text that was copied from here.');
    ctl.set(look);
    setNote('Applied. Undo takes it back.');
    setText('');
  };
  return (
    <div className="mc-settings ml-share">
      <label htmlFor={`${box}-out`} className="field-note">
        Your look as text (small enough to send in a message):
      </label>
      <textarea
        id={`${box}-out`}
        readOnly
        rows={5}
        value={mine}
        onFocus={(e) => e.currentTarget.select()}
      />
      <button type="button" className="btn" onClick={() => void copy()}>
        {copied ? <CheckIcon size={14} aria-hidden /> : <CopyIcon size={14} aria-hidden />}
        {copied ? 'Copied' : 'Copy the look'}
      </button>
      <label htmlFor={`${box}-in`} className="field-note">
        Paste a look from another dashboard:
      </label>
      <textarea
        id={`${box}-in`}
        rows={4}
        value={text}
        maxLength={MAX_LOOK_BYTES * 4}
        spellCheck={false}
        placeholder='{ "preset": "aurora", ... }'
        onChange={(e) => {
          setText(e.target.value);
          setNote('');
        }}
      />
      <button type="button" className="btn primary" disabled={text.trim() === ''} onClick={paste}>
        <ClipboardTextIcon size={14} aria-hidden />
        Use this look
      </button>
      {note && (
        <small className="field-note" role="status">
          {note}
        </small>
      )}
    </div>
  );
}
