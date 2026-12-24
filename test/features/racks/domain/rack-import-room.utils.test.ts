import { describe, expect, it } from 'vitest';
import { previewImport } from '@/features/racks/domain/rack-import-preview.utils';
import { roomHint } from '@/features/racks/domain/rack-import-room.utils';
import { buildCandidates } from '@/features/racks/domain/rack-import.utils';
import { defaultPicks, placeOrder } from '@/features/racks/domain/rack-import-view.utils';
import { syncMounts } from '@/features/racks/domain/rack-layout.utils';
import { emptyPlan, rackItem } from './rack-core.fixture';
import { UNIFI_LAB_REGISTRY, UNIFI_LAB_STATES } from './rack-import-unifi-lab.fixture';

describe('a proposal that does not fit', () => {
  const found = buildCandidates(UNIFI_LAB_STATES, UNIFI_LAB_REGISTRY);
  const picks = defaultPicks(found);
  const run = (kind: string) => {
    const plan = syncMounts(emptyPlan([rackItem('r', kind, 2, 3, 0, { gear: { label: 'Wall' } })]));
    return previewImport(plan, 'r', found, picks, placeOrder(found, picks, 'top', []));
  };

  it('names what is left out, the U needed against the U free, and a cabinet that would hold it', () => {
    const p = run('rk_wall_6u_450'); // 7U of gear in 6U
    expect(p.skipped).toHaveLength(1);
    expect(p.skipped[0].why).toMatch(/^There is no free space for 2U in this rack\./);
    expect(p.lines.map((l) => l.name)).not.toContain(p.skipped[0].name);
    expect(p.hint).toMatch(/need 7U and this rack has 6U free, so 1 device does not fit/);
    expect(p.hint).toMatch(/Server cabinet 12U/);
  });

  it('says nothing when everything fits', () => {
    expect(run('rk_cab_42u_800x1000').hint).toBeUndefined();
  });

  it('says a piece is too deep for the rack when only its depth keeps it out', () => {
    const only = Object.fromEntries(
      Object.entries(picks).map(([key, p]) => [key, { ...p, on: key === 'dev:d_thor' }]),
    );
    const plan = syncMounts(
      emptyPlan([rackItem('r', 'rk_wall_6u_450', 2, 3, 0, { gear: { label: 'Wall' } })]),
    );
    const p = previewImport(plan, 'r', found, only, placeOrder(found, only, 'top', []));
    expect(p.skipped).toHaveLength(1);
    expect(p.skipped[0].why).toBe(
      'There is no free space for 2U in this rack. It is deeper than this rack.',
    );
  });

  it('counts what the rack already holds when it suggests a cabinet', () => {
    expect(roomHint(3, 1, 2, 1)).toMatch(/need 3U and this rack has 1U free/);
    expect(roomHint(30, 3, 20, 2)).toMatch(/add a larger rack to the plan and import there\.$/);
    expect(roomHint(3, 3, 0, 0)).toBeUndefined();
  });
});
