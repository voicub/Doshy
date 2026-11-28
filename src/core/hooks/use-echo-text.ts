'use client';
import { useState } from 'react';

/**
 * A text box over a value that the store cleans (trims, drops markup) before it comes back. While typing, the box keeps what was typed (so a space after a word
 * survives); when the value changes for another reason (undo, a conflict reload, another card) it takes the new value.
 */
export function useEchoText(value: string): [string, (typed: string) => void] {
  const [text, setText] = useState(value);
  const [seen, setSeen] = useState(value);
  if (value !== seen) {
    setSeen(value);
    if (value !== text.replace(/\s+/g, ' ').trim()) setText(value);
  }
  return [text, setText];
}
