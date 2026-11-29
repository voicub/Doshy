import { beforeEach, describe, expect, it } from 'vitest';
import { FloorPhotoPlanFileUseCase } from '@/features/floor-photo/data/floor-photo-plan-file.usecase';
import { FLOOR_PHOTO_NOTES } from '@/features/floor-photo/domain/plan-floor-photo-file.utils';
import { toBase64 } from '@/core/utils/base64.utils';
import type { PlanFileParts } from '@/features/plans/domain/plan-file.utils';
import { makePlan, makeRoom, planWithPhotos } from '@test/features/floor-photo/domain/floor-photo.fixture';
import { FakeFloorPhotoTexturesRepository } from '@test/features/floor-photo/domain/floor-photo-textures.repository.fake';

const A = 'floor-aaaaaaaaaaaaaaaaaaaaaaaa';
const B = 'floor-bbbbbbbbbbbbbbbbbbbbbbbb';
const bytes = (...n: number[]) => new Uint8Array(n).buffer;
const block = (...n: number[]) => ({ mime: 'image/webp', b64: toBase64(bytes(...n)) });
const parts = (plan: PlanFileParts['plan'], floorPhotos?: unknown): PlanFileParts => ({ plan, custom: undefined, identity: null, ...(floorPhotos === undefined ? {} : { floorPhotos }) });
const photoIds = (plan: PlanFileParts['plan']) => plan.rooms.map((r) => r.floorPhoto?.resourceId);

describe('FloorPhotoPlanFileUseCase', () => {
  let repo: FakeFloorPhotoTexturesRepository;
  let useCase: FloorPhotoPlanFileUseCase;
  beforeEach(() => {
    repo = new FakeFloorPhotoTexturesRepository();
    useCase = new FloorPhotoPlanFileUseCase(repo);
  });

  describe('blocksFor', () => {
    it('is null when the plan uses no floor photo and never asks the server', async () => {
      expect(await useCase.blocksFor(makePlan(makeRoom('a')))).toBeNull();
      expect(repo.calls).toEqual([]);
    });

    it('gives each used texture once, as base64 with its type', async () => {
      await repo.put({ id: A, mime: 'image/webp', meta: {} }, bytes(1, 2, 3));
      const plan = planWithPhotos(A, A);
      expect(await useCase.blocksFor(plan)).toEqual({ [A]: block(1, 2, 3) });
      expect(repo.callsTo('getFile')).toHaveLength(1);
    });

    it('leaves out a texture the server does not have or cannot give, and keeps the others', async () => {
      await repo.put({ id: A, mime: 'image/png; charset=x', meta: {} }, bytes(9));
      await repo.put({ id: B, mime: 'image/webp', meta: {} }, bytes(8));
      repo.failNext('getFile'); // the first one asked (A) fails
      const blocks = await useCase.blocksFor(planWithPhotos(A, 'floor-cccccccccccccccccccccccc', B));
      expect(Object.keys(blocks ?? {})).toEqual([B]);
    });

    it('leaves out a texture whose stored type is not an image type we keep, and is null when nothing is left', async () => {
      await repo.put({ id: A, mime: 'text/html', meta: {} }, bytes(1));
      expect(await useCase.blocksFor(planWithPhotos(A))).toBeNull();
    });
  });

  describe('restore', () => {
    it('returns the plan untouched when it uses no floor photo', async () => {
      const plan = makePlan(makeRoom('a'));
      expect(await useCase.restore(parts(plan, { [A]: block(1) }))).toEqual({ plan, note: null });
      expect(repo.calls).toEqual([]);
    });

    it('stores the textures of the file, in room order, with the type and a floor-photo use', async () => {
      const result = await useCase.restore(parts(planWithPhotos(B, A), { [A]: block(1), [B]: block(2, 3) }));
      expect(result.note).toBeNull();
      expect(photoIds(result.plan)).toEqual([B, A]);
      expect([...repo.files.keys()]).toEqual([B, A]);
      expect(repo.files.get(B)).toMatchObject({ mime: 'image/webp', meta: { use: 'floor-photo' } });
      expect(new Uint8Array(repo.files.get(B)!.buf)).toEqual(new Uint8Array([2, 3]));
    });

    it('never overwrites a texture already on the server', async () => {
      await repo.put({ id: A, mime: 'image/png', meta: {} }, bytes(7));
      await useCase.restore(parts(planWithPhotos(A), { [A]: block(1) }));
      expect(repo.callsTo('put')).toHaveLength(1); // only the setup call
      expect(new Uint8Array(repo.files.get(A)!.buf)).toEqual(new Uint8Array([7]));
    });

    it('takes a photo the file did not bring off its rooms and says so', async () => {
      const result = await useCase.restore(parts(planWithPhotos(A, B), { [A]: block(1) }));
      expect(result.note).toBe(FLOOR_PHOTO_NOTES.missing);
      expect(photoIds(result.plan)).toEqual([A, undefined]);
    });

    it('treats a bad block like a missing one', async () => {
      const result = await useCase.restore(parts(planWithPhotos(A), { [A]: { mime: 'text/html', b64: 'AAAA' } }));
      expect(result.note).toBe(FLOOR_PHOTO_NOTES.missing);
      expect(photoIds(result.plan)).toEqual([undefined]);
      expect(repo.files.size).toBe(0);
    });

    it('takes off only the photo that could not be stored, and the failed note wins over the missing one', async () => {
      repo.failNext('put'); // A fails, B goes through
      const result = await useCase.restore(parts(planWithPhotos(A, B, 'floor-cccccccccccccccccccccccc'), { [A]: block(1), [B]: block(2) }));
      expect(result.note).toBe(FLOOR_PHOTO_NOTES.failed);
      expect(photoIds(result.plan)).toEqual([undefined, B, undefined]);
      expect([...repo.files.keys()]).toEqual([B]);
    });

    it('takes every found photo off when the server cannot even be asked what it has', async () => {
      repo.failNext('listIds');
      const result = await useCase.restore(parts(planWithPhotos(A, B), { [A]: block(1), [B]: block(2) }));
      expect(result.note).toBe(FLOOR_PHOTO_NOTES.failed);
      expect(photoIds(result.plan)).toEqual([undefined, undefined]);
      expect(repo.callsTo('put')).toHaveLength(0);
    });

    it('ignores texture blocks the plan does not use', async () => {
      await useCase.restore(parts(planWithPhotos(A), { [A]: block(1), [B]: block(2) }));
      expect([...repo.files.keys()]).toEqual([A]);
    });
  });
});
