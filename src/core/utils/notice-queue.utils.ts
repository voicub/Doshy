// Pure: which notice the tray shows and which wait behind the count chip. No React, no stores. Rules: docs/notices.md.
import type { TrayNotice } from '@/core/components/ui/notice-tray.model';

/** Lower is more urgent: critical, then the answer to what the person just did, then warnings, then everything else. */
export function rankOf(n: TrayNotice): number {
  if (n.severity === 'critical') return 0;
  if (n.reply) return 1;
  if (n.severity === 'warning') return 2;
  return 3;
}

const DEFAULT_WEIGHT = 50;

/** Most urgent first; inside a rank by weight, then the newer, then the id so the order never flickers between renders. */
function byPriority(a: TrayNotice, b: TrayNotice): number {
  return (
    rankOf(a) - rankOf(b) ||
    (a.weight ?? DEFAULT_WEIGHT) - (b.weight ?? DEFAULT_WEIGHT) ||
    (b.at ?? 0) - (a.at ?? 0) ||
    a.id.localeCompare(b.id)
  );
}

export type TrayPick = {
  /** The one row shown expanded, or null (nothing to say, or only quiet notices). */
  top: TrayNotice | null;
  /** Everything else in priority order: the count chip's list. */
  rest: readonly TrayNotice[];
};

/**
 * `hidden`: ids a person closed for this session (only quiet notices can be). A notice is shown once: of two with the same key the higher ranked stays.
 * A quiet notice never takes the row, so the calm status of the house does not push the picture down.
 */
export function pickTray(
  notices: readonly TrayNotice[],
  hidden: ReadonlySet<string> = new Set(),
): TrayPick {
  const seen = new Set<string>();
  const list: TrayNotice[] = [];
  for (const n of notices.filter((x) => !hidden.has(x.id)).sort(byPriority)) {
    const key = n.key ?? n.id;
    if (seen.has(key)) continue;
    seen.add(key);
    list.push(n);
  }
  const at = list.findIndex((n) => !n.quiet);
  if (at < 0) return { top: null, rest: list };
  return { top: list[at], rest: list.filter((_, i) => i !== at) };
}

/** Auto-dismiss time of the shown notice, or null when it stays until answered: a critical one never expires, whatever its source says; any other expires only when the source gave it a `ttl`. */
export function expiryOf(n: TrayNotice | null): number | null {
  if (!n || n.severity === 'critical') return null;
  return n.ttl && n.ttl > 0 ? n.ttl : null;
}
