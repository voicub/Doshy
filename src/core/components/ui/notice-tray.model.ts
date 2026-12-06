import type { ReactNode } from 'react';
import type { NoticeAction, NoticeSeverity } from './notice';

/**
 * One thing the tray can say. Every source (alerts, connection, scenes, plans, health ...) maps its own state to this shape; the tray never knows where it came from.
 * Rules in docs/notices.md: critical first, one row shown, the rest behind the count chip, a notice with the same `key` is shown once.
 */
export type TrayNotice = {
  /** Unique among the notices of one render; changes when the content changes (a quiet dismissal is remembered per id). */
  id: string;
  /** What the notice is about: two entries with the same key are one notice, the higher ranked wins. Defaults to `id`. */
  key?: string;
  severity: NoticeSeverity;
  title: string;
  text?: string;
  actions?: readonly NoticeAction[];
  /** The close button: clears the source (a store flag, a message). Omit for a notice that goes away by itself or must be answered. */
  onDismiss?: () => void;
  dismissLabel?: string;
  /** Background status (Home health, Twin health, Advisor): lives behind the count chip, never takes the row, and a close button hides it for this session. */
  quiet?: boolean;
  /** The direct answer to something the person just did (a scene ran, a toggle failed, Undo): ranks above warnings and info. */
  reply?: boolean;
  /** Milliseconds a calm notice stays once it is the shown row, with no pointer or focus on the tray; then `onDismiss` runs. Ignored on critical. */
  ttl?: number;
  /** Order inside a rank, lower first (alerts keep their own queue order). Default 50. */
  weight?: number;
  /** When it started (ms); the newer first among equals. */
  at?: number;
  /** Rich content under the row: the plan conflict choice, the shut-off step of a leak, the first run steps. */
  body?: ReactNode;
};
