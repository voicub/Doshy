import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useEditUi } from '@/features/plan-editor/application/edit.store';
import { useFlowUi } from '@/features/plan-editor/application/flow-ui.store';
import { entriesOf, pickIndex } from '@/features/plan-editor/domain/pick-index.utils';
import {
  floorAt,
  gizmoUnderPointer,
  picking,
  placing,
  rankAt,
  rel,
  surfaceAt,
} from '@/features/plan-editor/presentation/edit/controller-ctx.utils';
import { useStore } from '@/features/plans/application/plans.store';
import type { Plan } from '@/features/plans/domain/plan.model';
import { makeItem, makePlan } from '@test/features/plans/domain/plan.fixture';
import { makeCtx, pointer, stubBrowser } from './controller.harness';

vi.mock(
  '@/core/di/container',
  async () => (await import('@test/core/di/container.fake')).containerModule,
);

const get = () => useStore.getState();
const piece = (id: string, overrides = {}) =>
  makeItem({ id, kind: 'ektorp', x: 0, y: 0, w: 2, d: 1, h: 0.8, ...overrides });

function load(plan: Plan) {
  useStore.setState(useStore.getInitialState(), true);
  useStore.setState({ plan, view: 'furniture' });
  useEditUi.setState(useEditUi.getInitialState(), true);
  useFlowUi.setState(useFlowUi.getInitialState(), true);
  pickIndex.entries = entriesOf(plan, undefined, false);
}

describe('controller context', () => {
  beforeEach(() => stubBrowser());
  afterEach(() => vi.unstubAllGlobals());

  it('turns a client position into a point inside the canvas box', () => {
    const c = makeCtx();
    expect(rel(c, { clientX: 130, clientY: 70 })).toEqual({ x: 130, y: 70 });
  });

  describe('floorAt', () => {
    it('is the plan point under the pointer', () => {
      load(makePlan());
      const p = floorAt(makeCtx(), pointer(1.5, -2));
      expect(p?.x).toBeCloseTo(1.5, 3);
      expect(p?.y).toBeCloseTo(-2, 3);
    });

    it('follows a lifted piece: the same pointer lands elsewhere on a raised plane only for a tilted ray, so the point stays under a top-down camera', () => {
      load(makePlan());
      const p = floorAt(makeCtx(), pointer(1, 1), 1.3);
      expect(p?.x).toBeCloseTo(1, 3);
      expect(p?.y).toBeCloseTo(1, 3);
    });
  });

  describe('surfaceAt', () => {
    it('lands on the level floor inside the building', () => {
      load(makePlan());
      const c = makeCtx();
      floorAt(c, pointer(2, 2)); // aims the ray
      expect(surfaceAt(c, 'L0', 0)?.y).toBe(0);
    });
  });

  describe('placing and picking', () => {
    it('placing is the dragged kind, else the armed add tool, else nothing', () => {
      load(makePlan());
      expect(placing()).toBeNull();
      get().setTool('add:ektorp');
      expect(placing()).toBe('ektorp');
      useEditUi.getState().set({ dragKind: 'lamp' });
      expect(placing()).toBe('lamp');
    });

    it('Furniture mode picks unless a kind is being placed; the Home Assistant view picks only outside the Connect tool', () => {
      load(makePlan());
      const furniture = makeCtx(true);
      const ha = makeCtx(false);
      expect(picking(furniture)).toBe(true);
      expect(picking(ha)).toBe(true);
      useFlowUi.getState().setOn(true);
      expect(picking(ha)).toBe(false);
      useEditUi.getState().set({ dragKind: 'ektorp' });
      expect(picking(furniture)).toBe(false);
    });
  });

  describe('rankAt', () => {
    it('lists everything under the pointer, best first', () => {
      load(
        makePlan({
          items: [
            piece('table', { h: 0.75 }),
            piece('book', { w: 0.3, d: 0.2, h: 0.04, elev: 0.75 }),
          ],
        }),
      );
      const all = rankAt(makeCtx(), pointer(0, 0));
      expect(all.map((p) => p.id).sort()).toEqual(['book', 'table']);
    });

    it('is empty over bare floor', () => {
      load(makePlan({ items: [piece('a')] }));
      expect(rankAt(makeCtx(), pointer(3, 3))).toEqual([]);
    });

    it('leaves locked pieces out in Furniture mode unless asked raw', () => {
      load(makePlan({ items: [piece('a', { locked: true })] }));
      const c = makeCtx();
      expect(rankAt(c, pointer(0, 0))).toEqual([]);
      expect(rankAt(c, pointer(0, 0), true).map((p) => p.id)).toEqual(['a']);
    });

    it('keeps locked pieces in the Home Assistant view', () => {
      load(makePlan({ items: [piece('a', { locked: true })] }));
      expect(rankAt(makeCtx(false), pointer(0, 0)).map((p) => p.id)).toEqual(['a']);
    });

    it('"Pick through" drops the best one', () => {
      load(
        makePlan({
          items: [
            piece('table', { h: 0.75 }),
            piece('book', { w: 0.3, d: 0.2, h: 0.04, elev: 0.75 }),
          ],
        }),
      );
      const c = makeCtx();
      const best = rankAt(c, pointer(0, 0))[0].id;
      useEditUi.getState().set({ passThrough: true });
      const rest = rankAt(c, pointer(0, 0));
      expect(rest.map((p) => p.id)).not.toContain(best);
      expect(rest).toHaveLength(1);
    });
  });

  describe('gizmoUnderPointer', () => {
    it('is null with nothing selected, in the Home Assistant view and for a locked piece', () => {
      load(makePlan({ items: [piece('a')] }));
      const c = makeCtx();
      floorAt(c, pointer(0, 0));
      expect(gizmoUnderPointer(c)).toBeNull();
      get().select({ type: 'item', id: 'a' });
      expect(gizmoUnderPointer(makeCtx(false))).toBeNull();
      load(makePlan({ items: [piece('a', { locked: true })] }));
      get().select({ type: 'item', id: 'a' });
      expect(gizmoUnderPointer(c)).toBeNull();
    });
  });
});
