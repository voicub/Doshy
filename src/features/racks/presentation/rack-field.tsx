'use client';
import { useEffect, useId, useState, type KeyboardEvent } from 'react';
import Eyebrow from '@/core/components/ui/eyebrow';

type Props = {
  label: string;
  value: string;
  max: number;
  /** The text is saved when the field is left or Enter is pressed (Ctrl or Command with Enter for a note), never per keystroke: one undo step per edit. */
  onCommit: (text: string) => void;
  multiline?: boolean;
  placeholder?: string;
  disabled?: boolean;
  hint?: string;
};

/** A text field that commits on blur or Enter and goes back to what it said on Escape (the Escape does not also close the panel). */
export default function RackText({
  label,
  value,
  max,
  onCommit,
  multiline,
  placeholder,
  disabled,
  hint,
}: Props) {
  const id = useId();
  const [draft, setDraft] = useState(value);
  useEffect(() => setDraft(value), [value]);
  const commit = () => {
    const next = draft.trim();
    if (next === value.trim()) return setDraft(value);
    onCommit(next);
  };
  const keys = (e: KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    if (e.key === 'Escape') {
      e.stopPropagation();
      setDraft(value);
      e.currentTarget.blur();
    } else if (e.key === 'Enter' && (!multiline || e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      e.currentTarget.blur();
    }
  };
  const common = {
    id,
    value: draft,
    maxLength: max,
    placeholder,
    disabled,
    onChange: (e: { target: { value: string } }) => setDraft(e.target.value),
    onBlur: commit,
    onKeyDown: keys,
    'aria-describedby': hint ? `${id}-hint` : undefined,
  };
  return (
    <div className="field rk-field">
      <label htmlFor={id}>
        <Eyebrow>{label}</Eyebrow>
      </label>
      {multiline ? <textarea rows={3} {...common} /> : <input type="text" {...common} />}
      {(hint || multiline) && (
        <small id={`${id}-hint`} className="field-note">
          {hint ?? ''}
          {multiline ? `${hint ? ' ' : ''}${draft.length} of ${max}` : ''}
        </small>
      )}
    </div>
  );
}
