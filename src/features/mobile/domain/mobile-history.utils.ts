import type { MobileDashboard } from './mobile-dashboard.model';

/**
 * Undo and redo for the configurator: snapshots of what a person can edit (name, look, layout, and every tab with its cards, so adding, moving, renaming or deleting a
 * tab or card is one step). Pure (the store owns the one instance and the clock), so it is tested without a browser.
 * Typing in one field is one step, not one per letter: edits of the same field that follow each other within `COALESCE_MS` share a step. Dragging a slider counts as one field.
 */

export type Draft = Pick<
  MobileDashboard,
  | 'name'
  | 'icon'
  | 'columns'
  | 'planId'
  | 'haConnection'
  | 'accent'
  | 'density'
  | 'view'
  | 'tabs'
  | 'layout'
  | 'style'
  | 'motion'
  | 'look'
>;
export const DRAFT_KEYS: readonly (keyof Draft)[] = [
  'name',
  'icon',
  'columns',
  'planId',
  'haConnection',
  'accent',
  'density',
  'view',
  'tabs',
  'layout',
  'style',
  'motion',
  'look',
];

export const MAX_STEPS = 50;
export const COALESCE_MS = 1000;

export type History = {
  past: Draft[];
  future: Draft[];
  /** the field the last step changed, and when */ last: { key: string; at: number } | null;
};
export const emptyHistory = (): History => ({ past: [], future: [], last: null });

export const draftOf = (d: MobileDashboard): Draft => ({
  name: d.name,
  icon: d.icon,
  columns: d.columns,
  planId: d.planId,
  haConnection: d.haConnection,
  accent: d.accent,
  density: d.density,
  view: d.view,
  tabs: d.tabs,
  layout: d.layout,
  style: d.style,
  motion: d.motion,
  look: d.look,
});

/** The fields of `b` that differ from `a`: what a save has to send. Empty = nothing to save. A look removed is sent as `null` (JSON drops undefined). */
export function diffDraft(a: Draft, b: Draft): Partial<Draft> {
  const out: Record<string, unknown> = {};
  for (const k of DRAFT_KEYS)
    if (a[k] !== b[k] && JSON.stringify(a[k]) !== JSON.stringify(b[k])) out[k] = b[k] ?? null;
  return out as Partial<Draft>;
}

/** Remember `before` (the state an edit is about to replace) as an undo step. `key` names the edited field; the same key again soon after joins the earlier step. A new edit clears redo. */
export function recordEdit(h: History, before: Draft, key: string, now: number): History {
  const joins =
    h.last !== null && h.last.key === key && now - h.last.at < COALESCE_MS && h.past.length > 0;
  return {
    past: joins ? h.past : [...h.past, before].slice(-MAX_STEPS),
    future: [],
    last: { key, at: now },
  };
}

/** Step back: the state to show and the new history, or null when there is nothing to undo. */
export function undoStep(h: History, current: Draft): { draft: Draft; history: History } | null {
  const draft = h.past.at(-1);
  return draft
    ? { draft, history: { past: h.past.slice(0, -1), future: [...h.future, current], last: null } }
    : null;
}

export function redoStep(h: History, current: Draft): { draft: Draft; history: History } | null {
  const draft = h.future.at(-1);
  return draft
    ? { draft, history: { past: [...h.past, current], future: h.future.slice(0, -1), last: null } }
    : null;
}
