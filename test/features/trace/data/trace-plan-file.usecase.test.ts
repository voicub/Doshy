import { beforeEach, describe, expect, it } from 'vitest';
import { toBase64 } from '@/core/utils/base64.utils';
import { TRACE_NOTES } from '@/features/plans/domain/plan-trace-file.utils';
import type { PlanFileParts } from '@/features/plans/domain/plan-file.utils';
import { TracePlanFileUseCase } from '@/features/trace/data/trace-plan-file.usecase';
import { FakeTraceImagesRepository } from '@test/features/trace/domain/trace-images.repository.fake';
import { TRACE_ID, makeTracedPlan, makeTrace } from '@test/features/trace/domain/trace.fixture';
import { makePlan } from '@test/features/plans/domain/plan.fixture';

const BYTES = [137, 80, 78, 71];
const block = { mime: 'image/png', b64: toBase64(new Uint8Array(BYTES).buffer) };
const parts = (plan = makeTracedPlan(), traceImage: unknown = block): PlanFileParts =>
  ({ plan, traceImage }) as PlanFileParts;

describe('TracePlanFileUseCase', () => {
  let images: FakeTraceImagesRepository;
  let useCase: TracePlanFileUseCase;
  beforeEach(() => {
    images = new FakeTraceImagesRepository();
    useCase = new TracePlanFileUseCase(images);
  });

  describe('imageFor', () => {
    it('gives the stored picture as a block with its type and bytes', async () => {
      images.seed(TRACE_ID, 'image/png', BYTES);
      expect(await useCase.imageFor(makeTracedPlan())).toEqual(block);
    });

    it('ignores the parameters of the stored type', async () => {
      images.seed(TRACE_ID, 'Image/JPEG; charset=x', BYTES);
      expect((await useCase.imageFor(makeTracedPlan()))?.mime).toBe('image/jpeg');
    });

    it('is null for a plan with no trace, without asking the server', async () => {
      expect(await useCase.imageFor(makePlan())).toBeNull();
      expect(images.calls).toEqual([]);
    });

    it('is null for a trace that is not usable', async () => {
      const broken = makeTracedPlan({}, { ...makeTrace(), resourceId: '../x' });
      expect(await useCase.imageFor(broken)).toBeNull();
      expect(images.calls).toEqual([]);
    });

    it('is null when the server no longer has the picture', async () => {
      expect(await useCase.imageFor(makeTracedPlan())).toBeNull();
    });

    it('is null for a stored type a trace cannot be', async () => {
      images.seed(TRACE_ID, 'image/svg+xml');
      expect(await useCase.imageFor(makeTracedPlan())).toBeNull();
    });

    it('is null when the server cannot be asked', async () => {
      images.failNext('getFile');
      expect(await useCase.imageFor(makeTracedPlan())).toBeNull();
    });
  });

  describe('restore', () => {
    it('stores the picture of the file under the plan own id and keeps the plan', async () => {
      const plan = makeTracedPlan();

      const got = await useCase.restore(parts(plan));

      expect(got).toEqual({ plan, note: null });
      const stored = images.images.get(TRACE_ID);
      expect(stored).toMatchObject({
        mime: 'image/png',
        name: 'Floor plan image',
        meta: { use: 'trace', w: 800, h: 600 },
      });
      expect([...new Uint8Array(stored?.buf ?? new ArrayBuffer(0))]).toEqual(BYTES);
    });

    it('never overwrites a picture the server already has', async () => {
      images.seed(TRACE_ID, 'image/jpeg', [9]);
      const plan = makeTracedPlan();

      expect(await useCase.restore(parts(plan))).toEqual({ plan, note: null });
      expect(images.callsTo('putImage')).toEqual([]);
      expect(images.images.get(TRACE_ID)?.mime).toBe('image/jpeg');
    });

    it('needs nothing for a plan without a trace', async () => {
      const plan = makePlan();
      expect(await useCase.restore(parts(plan, null))).toEqual({ plan, note: null });
      expect(images.calls).toEqual([]);
    });

    it('opens the plan without its picture, with the note, when the file has no picture', async () => {
      const got = await useCase.restore(parts(makeTracedPlan(), null));
      expect(got.note).toBe(TRACE_NOTES.missing);
      expect(got.plan).not.toHaveProperty('trace');
      expect(images.callsTo('putImage')).toEqual([]);
    });

    it('opens the plan without its picture when the block is not a picture', async () => {
      const got = await useCase.restore(parts(makeTracedPlan(), { mime: 'text/html', b64: 'AAAA' }));
      expect(got.note).toBe(TRACE_NOTES.missing);
      expect(got.plan.trace).toBeUndefined();
    });

    it('opens the plan without its picture, with the note, when the upload fails', async () => {
      images.failNext('putImage');
      const got = await useCase.restore(parts());
      expect(got.note).toBe(TRACE_NOTES.failed);
      expect(got.plan.trace).toBeUndefined();
    });

    it('says the picture failed when the server cannot say what it has', async () => {
      images.failNext('hasImage');
      expect((await useCase.restore(parts())).note).toBe(TRACE_NOTES.failed);
    });

    it('keeps the rest of the plan when it drops the trace', async () => {
      const plan = makeTracedPlan({ walls: [{ id: 'w', a: { x: 0, y: 0 }, b: { x: 1, y: 0 }, style: 'plaster' }] });
      const got = await useCase.restore(parts(plan, null));
      expect(got.plan.walls).toEqual(plan.walls);
    });
  });
});
