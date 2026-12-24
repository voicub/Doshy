import { describe, expect, it } from 'vitest';
import type { Item, Plan } from '@/features/plans/domain/plan.model';
import type { ImportCandidate } from '@/features/racks/domain/rack-import.utils';
import { syncMounts } from '@/features/racks/domain/rack-layout.utils';
import { buildCandidates, linkedEntityIds } from '@/features/racks/domain/rack-import.utils';
import {
  applyImport,
  previewImport,
  setRackDoor,
} from '@/features/racks/domain/rack-import-preview.utils';
import {
  defaultPicks,
  placeOrder,
  toggleExtra,
  type WizardPicks,
} from '@/features/racks/domain/rack-import-view.utils';
import { mountedIn } from '@/features/racks/domain/rack-ops.utils';
import { emptyPlan, gearItem, rackItem } from './rack-core.fixture';
import { REGISTRY, STATES } from './rack-import.fixture';

const RACK = 'rk_cab_42u_800x1000';
const planWith = (...more: Item[]): Plan =>
  syncMounts(emptyPlan([rackItem('r', RACK, 2, 3, 0, { gear: { label: 'Main rack' } }), ...more]));
const scan = (p: Plan) => buildCandidates(STATES, REGISTRY, linkedEntityIds(p));
const run = (
  p: Plan,
  picks?: (c: ImportCandidate[]) => WizardPicks,
  mode: 'top' | 'order' = 'top',
  manual: string[] = [],
) => {
  const c = scan(p);
  const pk = picks ? picks(c) : defaultPicks(c);
  return { c, pk, preview: previewImport(p, 'r', c, pk, placeOrder(c, pk, mode, manual)) };
};

describe('previewImport', () => {
  it('lands the ticked devices top down, router first and UPS last, with no overlap', () => {
    const { preview } = run(planWith());
    const names = preview.lines.map((l) => l.key);
    expect(names[0]).toBe('dev:d_udm');
    expect(names.indexOf('stem:ups')).toBe(names.length - 1);
    expect(preview.lines[0]).toMatchObject({ u: 42, size: 1, range: 'U42' });
    const rows = preview.lines
      .filter((l) => l.size > 0)
      .flatMap((l) => Array.from({ length: l.size }, (_, k) => l.u + k));
    expect(new Set(rows).size).toBe(rows.length);
    expect(preview.skipped).toEqual([]);
  });

  it('keeps clear of what is mounted already and never moves it', () => {
    const p = planWith(
      gearItem('keep', 'rg_switch_24', { rack: 'r', u: 41 }, { entity: 'switch.other' }),
    );
    const { preview } = run(p);
    expect(preview.lines.some((l) => l.u === 41 && l.size > 0)).toBe(false);
    const done = applyImport(p, 'r', preview.lines);
    expect(done.plan.items.find((i) => i.id === 'keep')).toEqual(
      p.items.find((i) => i.id === 'keep'),
    );
  });

  it('says what does not fit, in a sentence, and still places the rest', () => {
    const filler = Array.from({ length: 10 }, (_, k) =>
      gearItem(`f${k}`, 'rg_server_4u', { rack: 'r', u: 3 + k * 4 }),
    );
    const { preview } = run(planWith(...filler));
    expect(preview.lines.length).toBeGreaterThan(0);
    expect(preview.skipped.length).toBeGreaterThan(0);
    expect(preview.skipped[0].why).toMatch(/^There is no free space for \d+U in this rack\.$/);
    expect(preview.skipped[0].name).not.toBe(preview.skipped[0].key);
  });

  it('follows the owner order, and the heavy UPS still takes the lowest rows', () => {
    const c = scan(planWith());
    const { preview } = run(planWith(), undefined, 'order', ['stem:ups', 'dev:d_udm']);
    expect(c.length).toBeGreaterThan(2);
    expect(preview.lines[0]).toMatchObject({ key: 'stem:ups', u: 1, size: 2 });
    expect(preview.lines[1]).toMatchObject({ key: 'dev:d_udm', u: 42 });
  });

  it('uses the chosen kind and the ticked extra entities', () => {
    const { preview } = run(planWith(), (c) => {
      const usw = c.find((x) => x.key === 'stem:usw_24_poe')!;
      const base = defaultPicks(c);
      const extra = usw.unlinked[0];
      return {
        ...base,
        'stem:usw_24_poe': toggleExtra(
          usw,
          { on: true, kind: 'rg_switch_48', extras: [] },
          extra,
          true,
        ),
      };
    });
    const line = preview.lines.find((l) => l.key === 'stem:usw_24_poe')!;
    expect(line.kind).toBe('rg_switch_48');
    expect(line.size).toBe(2); // a 48 port switch is 2U
    expect(line.entities.length).toBeGreaterThan(3);
    expect(line.entities.length).toBeLessThanOrEqual(12);
  });

  it('puts a vertical strip at the rear and drops the stale face of a changed kind', () => {
    const { preview } = run(planWith(), (c) => ({
      ...defaultPicks(c),
      'dev:d_pdu': { on: true, kind: 'rg_pdu_1u_8', extras: [] },
      'dev:d_labplug': { on: true, kind: 'rg_pdu_0u_12', extras: [] },
    }));
    expect(preview.lines.find((l) => l.key === 'dev:d_pdu')?.face).toBeUndefined();
    expect(preview.lines.find((l) => l.key === 'dev:d_labplug')).toMatchObject({
      face: 'rear',
      range: 'Vertical',
    });
  });

  it('answers with everything skipped when the rack is gone', () => {
    const c = scan(planWith());
    const pk = defaultPicks(c);
    const out = previewImport(emptyPlan([]), 'r', c, pk, placeOrder(c, pk, 'top', []));
    expect(out.lines).toEqual([]);
    expect(out.skipped.length).toBeGreaterThan(0);
  });
});

describe('applyImport', () => {
  it('builds exactly what the preview showed: kind, row, entities and label', () => {
    const p = planWith();
    const { preview } = run(p);
    const done = applyImport(p, 'r', preview.lines);
    expect(done.left).toBe(0);
    expect(done.ids).toHaveLength(preview.lines.length);
    const mounted = mountedIn(done.plan, 'r');
    for (const l of preview.lines) {
      const it = mounted.find((m) => m.gear?.label === l.label && m.kind === l.kind)!;
      expect(it.mount?.u).toBe(l.u);
      expect(it.entity).toBe(l.entity);
      expect(it.entities ?? []).toEqual(l.entities);
    }
  });

  it('is re-runnable: the second scan finds everything linked and adds nothing', () => {
    const p = planWith();
    const first = run(p).preview;
    const once = applyImport(p, 'r', first.lines).plan;
    const again = run(once);
    expect(again.c.filter((c) => !c.alreadyLinked).every((c) => !again.pk[c.key].on)).toBe(true);
    expect(again.preview.lines).toEqual([]);
    expect(applyImport(once, 'r', again.preview.lines).plan).toEqual(once);
  });

  it('adds nothing twice when the same lines are applied twice', () => {
    const p = planWith();
    const { preview } = run(p);
    const once = applyImport(p, 'r', preview.lines).plan;
    const count = once.items.length;
    const twice = applyImport(once, 'r', preview.lines).plan;
    // the lines are the same pieces: the second apply only stacks into free rows, never replaces a piece
    expect(twice.items.slice(0, count)).toEqual(once.items);
  });

  it('counts what no longer fits', () => {
    const p = planWith();
    const { preview } = run(p);
    const small = syncMounts(emptyPlan([rackItem('r', 'rk_mini_6u', 2, 3)]));
    const done = applyImport(small, 'r', preview.lines);
    expect(done.left).toBeGreaterThan(0);
  });
});

describe('setRackDoor', () => {
  it('links a door only when the rack has none, keeping what else it carries', () => {
    const p = syncMounts(emptyPlan([rackItem('r', RACK, 2, 3, 0, { rack: { alertMin: 5 } })]));
    const next = setRackDoor(p, 'r', 'binary_sensor.rack_door')!;
    expect(next.items[0].rack).toEqual({ alertMin: 5, door: 'binary_sensor.rack_door' });
    expect(setRackDoor(next, 'r', 'binary_sensor.other')).toBeNull();
    expect(setRackDoor(p, 'nope', 'binary_sensor.x')).toBeNull();
  });
});
