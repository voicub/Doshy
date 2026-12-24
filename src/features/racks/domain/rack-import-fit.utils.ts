// Making a stack fit a small rack, honestly. A mini PC does not need 2U of server: a half width row holds two small things side by side (a mini PC and a coordinator on one shelf). When the
// ticked devices do not fit, the wizard offers to mount the server guesses as mini PCs and the small board trays half width, and says which ones change. Pure; nothing is applied here.
import type { ImportCandidate } from './rack-import-candidate.utils';
import type { Plan } from '@/features/plans/domain/plan.model';
import { previewImport, type Preview } from './rack-import-preview.utils';
import {
  kindOf,
  placeOrder,
  type PlaceMode,
  type RowPick,
  type WizardPicks,
} from './rack-import-view.utils';

/** Kind to the half width kind that stands in for it. */
const HALF_KIND: Readonly<Record<string, string>> = {
  rg_server_1u: 'rg_minipc_half_1u',
  rg_server_2u: 'rg_minipc_half_1u',
  rg_server_3u: 'rg_minipc_half_1u',
  rg_server_4u: 'rg_minipc_half_1u',
  rg_ap_tray_1u: 'rg_pi_tray_half',
  rg_pi_tray_19: 'rg_pi_tray_half',
};

/** The ticked devices whose kind has a half width stand-in, with the kind they would become. A kind the owner chose himself stays. */
export function halfWidthChanges(
  candidates: readonly ImportCandidate[],
  picks: WizardPicks,
): { key: string; name: string; kind: string }[] {
  return candidates.flatMap((c) => {
    const pick = picks[c.key];
    const half = HALF_KIND[kindOf(c, pick)];
    return pick?.on && !c.alreadyLinked && !pick.kind && half
      ? [{ key: c.key, name: c.name, kind: half }]
      : [];
  });
}

/** The picks with those kinds set. */
export function halfWidthPicks(
  candidates: readonly ImportCandidate[],
  picks: WizardPicks,
): WizardPicks {
  const next: WizardPicks = { ...picks };
  for (const { key, kind } of halfWidthChanges(candidates, picks))
    next[key] = { ...(picks[key] as RowPick), kind };
  return next;
}

export type FitOffer = { names: string[]; changed: WizardPicks; left: number };

/** The offer to mount the pieces half width, when something is left out now and fewer pieces would be with the change; null otherwise. */
export function halfWidthOffer(
  plan: Plan,
  rackId: string,
  candidates: readonly ImportCandidate[],
  picks: WizardPicks,
  now: Preview,
  mode: PlaceMode,
  manual: readonly string[],
): FitOffer | null {
  if (!now.skipped.some((s) => s.why.startsWith('There is no free space'))) return null;
  const changes = halfWidthChanges(candidates, picks);
  if (changes.length === 0) return null;
  const next = halfWidthPicks(candidates, picks);
  const after = previewImport(
    plan,
    rackId,
    candidates,
    next,
    placeOrder(candidates, next, mode, manual),
  );
  if (after.skipped.length >= now.skipped.length) return null;
  return {
    names: changes.map((c) => c.name),
    changed: Object.fromEntries(changes.map((c) => [c.key, next[c.key]])),
    left: after.skipped.length,
  };
}
