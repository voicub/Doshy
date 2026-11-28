import { useMemo, useRef, useState } from 'react';
import type { Part } from '@/features/catalog/domain/catalog.utils';
import {
  startParts,
  withCopy,
  withNewShape,
  withoutPart,
  type NewShape,
} from '@/features/catalog/domain/parts-edit.utils';

const HISTORY = 100;
const COALESCE_MS = 700; // typing or colour-dragging in one field is one undo step
type History = { past: Part[][]; future: Part[][]; key: string; at: number };

/** The shapes of a piece being built, the selected one, and every edit with its undo history. */
export type PartsEditor = {
  parts: Part[];
  /** The parts as the last edit left them (state may lag a render behind during a drag). */
  live: { current: Part[] };
  sel: number;
  setSel: (i: number) => void;
  /** The first parts the editor opened with: to tell whether anything changed. */
  initial: Part[];
  canUndo: () => boolean;
  canRedo: () => boolean;
  /** Replace the parts without an undo step (during a drag). */
  set: (next: Part[]) => void;
  /** Start an undo step (before a drag). `key` merges consecutive edits of one field into one step. */
  snapshot: (key?: string) => void;
  patch: (i: number, p: Partial<Part>, key?: string) => void;
  undo: () => void;
  redo: () => void;
  add: (shape: NewShape) => void;
  remove: (i: number) => void;
  copy: (i: number) => void;
};

export function usePartsEditor(draftParts: Part[]): PartsEditor {
  const initial = useMemo(() => startParts(draftParts), [draftParts]);
  const [parts, setParts] = useState<Part[]>(initial);
  const [sel, setSel] = useState(0);
  const live = useRef(parts);
  const hist = useRef<History>({ past: [], future: [], key: '', at: 0 });

  const set = (next: Part[]) => {
    live.current = next;
    setParts(next);
  };
  const snapshot = (key?: string) => {
    const h = hist.current;
    const now = Date.now();
    if (key && key === h.key && now - h.at < COALESCE_MS) {
      h.at = now;
      return;
    }
    h.past.push(live.current);
    if (h.past.length > HISTORY) h.past.shift();
    h.future = [];
    h.key = key ?? '';
    h.at = now;
  };
  const edit = (next: Part[], key?: string) => {
    snapshot(key);
    set(next);
  };
  const patch: PartsEditor['patch'] = (i, p, key) =>
    edit(
      live.current.map((x, j) => (j === i ? { ...x, ...p } : x)),
      key && `${i}:${key}`,
    );
  const undo = () => {
    const h = hist.current;
    const prev = h.past.pop();
    if (!prev) return;
    h.future.push(live.current);
    h.key = '';
    set(prev);
    setSel((s) => Math.min(s, prev.length - 1));
  };
  const redo = () => {
    const h = hist.current;
    const next = h.future.pop();
    if (!next) return;
    h.past.push(live.current);
    h.key = '';
    set(next);
  };
  const add: PartsEditor['add'] = (shape) => {
    const next = withNewShape(live.current, shape);
    if (next === live.current) return;
    edit(next);
    setSel(live.current.length - 1);
  };
  const remove = (i: number) => {
    const next = withoutPart(live.current, i);
    if (next === live.current) return;
    edit(next);
    setSel(Math.max(0, i - 1));
  };
  const copy = (i: number) => {
    const next = withCopy(live.current, i);
    if (next === live.current) return;
    edit(next);
    setSel(live.current.length - 1);
  };

  return {
    parts,
    live,
    sel,
    setSel,
    initial,
    canUndo: () => hist.current.past.length > 0,
    canRedo: () => hist.current.future.length > 0,
    set,
    snapshot,
    patch,
    undo,
    redo,
    add,
    remove,
    copy,
  };
}
