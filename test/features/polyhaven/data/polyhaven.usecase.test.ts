import { describe, expect, it } from 'vitest';
import { FakeLoggerService } from '@test/core/services/logger/logger.service.fake';
import { FakePolyHavenGateway } from '@test/features/polyhaven/domain/polyhaven.gateway.fake';
import { FakePolyHavenRequestGuard } from '@test/features/polyhaven/domain/polyhaven-request.guard.fake';
import { makePhItem } from '@test/features/polyhaven/domain/polyhaven.fixture';
import { PolyHavenUseCase } from '@/features/polyhaven/data/polyhaven.usecase';
import { PhError } from '@/features/polyhaven/domain/polyhaven.errors';

const WEBP = Uint8Array.from([...new TextEncoder().encode('RIFF'), 0, 0, 0, 0, ...new TextEncoder().encode('WEBPVP8 '), 1, 1, 1, 1]);
const PNG = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);

function setup() {
  const gateway = new FakePolyHavenGateway();
  const guard = new FakePolyHavenRequestGuard();
  const logger = new FakeLoggerService();
  return { gateway, guard, logger, useCase: new PolyHavenUseCase(gateway, guard, logger) };
}

describe('PolyHavenUseCase', () => {
  describe('the request guard', () => {
    it('answers its refusal and never touches the gateway', async () => {
      const { gateway, guard, useCase } = setup();
      const off = { ok: false, status: 403, body: { error: 'off', code: 'off' } } as const;
      guard.refuseWith(off);
      await expect(useCase.assets('models', null, null, null, null)).resolves.toEqual(off);
      await expect(useCase.info('models', 'ArmChair_01')).resolves.toEqual(off);
      await expect(useCase.thumb('ArmChair_01', null, null)).resolves.toEqual(off);
      await expect(useCase.download('model', 'ArmChair_01', null)).resolves.toEqual(off);
      expect(gateway.calls).toEqual([]);
    });
  });

  describe('assets', () => {
    it('answers one page of the listing', async () => {
      const { gateway, useCase } = setup();
      gateway.setListing('models', [makePhItem({ id: 'A_1', name: 'Alpha' }), makePhItem({ id: 'B_1', name: 'Beta' })]);
      const r = await useCase.assets('models', 'beta', null, null, null);
      expect(r).toMatchObject({ ok: true, value: { total: 1, page: 0, limit: 48 } });
      expect(r.ok && r.value.items.map((i) => i.id)).toEqual(['B_1']);
    });

    it.each([
      ['an unknown type', 'gizmos', '', null, '0', '48', 'Say which kind of asset: hdris, textures or models.'],
      ['a missing type', null, '', null, '0', '48', 'Say which kind of asset: hdris, textures or models.'],
      ['a too long search', 'models', 'x'.repeat(61), null, '0', '48', 'That search is not valid.'],
      ['an unknown chip', 'models', '', 'nope', '0', '48', 'That search is not valid.'],
      ['a page that is not a number', 'models', '', null, 'abc', '48', 'That page is not valid.'],
      ['a limit that is not a number', 'models', '', null, '0', 'Infinity', 'That page is not valid.'],
    ])('refuses %s with 400 and no code', async (_why, type, q, filter, page, limit, error) => {
      const { gateway, useCase } = setup();
      const r = await useCase.assets(type, q, filter, page, limit);
      expect(r).toEqual({ ok: false, status: 400, body: { error } });
      expect(gateway.callsTo('list')).toEqual([]);
    });
  });

  describe('info', () => {
    it('answers the item and its credit line', async () => {
      const { gateway, useCase } = setup();
      gateway.setListing('models', [makePhItem()]);
      await expect(useCase.info('models', 'ArmChair_01')).resolves.toEqual({ ok: true, value: { item: makePhItem(), credit: 'Arm Chair by Jane (Poly Haven, CC0)' } });
    });

    it('is a 404 without a code for an id Poly Haven does not list', async () => {
      const { useCase } = setup();
      await expect(useCase.info('models', 'Nothing_01')).resolves.toEqual({ ok: false, status: 404, body: { error: 'Poly Haven does not have that asset.' } });
    });

    it.each([[null, 'ArmChair_01'], ['models', null], ['models', '../etc']])('refuses type %j and id %j with 400', async (type, id) => {
      const { useCase } = setup();
      await expect(useCase.info(type, id)).resolves.toEqual({ ok: false, status: 400, body: { error: 'That is not a Poly Haven asset.' } });
    });
  });

  describe('thumb', () => {
    it('answers the bytes with the sniffed type and says whether a version was given', async () => {
      const { gateway, useCase } = setup();
      gateway.thumbs.set('ArmChair_01', PNG);
      const r = await useCase.thumb('ArmChair_01', '128', 'abcd1234');
      expect(r).toEqual({ ok: true, value: { bytes: PNG, mime: 'image/png', versioned: true } });
      expect(gateway.callsTo('thumb')[0].args).toEqual(['ArmChair_01', 128, 'abcd1234']);
    });

    it('falls back to webp and the 256 size, unversioned', async () => {
      const { gateway, useCase } = setup();
      gateway.thumbs.set('ArmChair_01', Uint8Array.from([1, 2, 3, 4]));
      const r = await useCase.thumb('ArmChair_01', null, null);
      expect(r).toMatchObject({ ok: true, value: { mime: 'image/webp', versioned: false } });
      expect(gateway.callsTo('thumb')[0].args).toEqual(['ArmChair_01', 256, undefined]);
    });

    it.each([['a/b', null], ['ArmChair_01', 'XYZ'], ['ArmChair_01', 'abc'], [null, null]])('refuses id %j with version %j', async (id, v) => {
      const { gateway, useCase } = setup();
      await expect(useCase.thumb(id, null, v)).resolves.toEqual({ ok: false, status: 400, body: { error: 'That is not a Poly Haven picture.' } });
      expect(gateway.calls).toEqual([]);
    });

    it('recognises a webp picture', async () => {
      const { gateway, useCase } = setup();
      gateway.thumbs.set('ArmChair_01', WEBP);
      expect(await useCase.thumb('ArmChair_01', null, null)).toMatchObject({ ok: true, value: { mime: 'image/webp' } });
    });
  });

  describe('download', () => {
    it('answers the file and its type; hdri defaults to 1k', async () => {
      const { gateway, useCase } = setup();
      const file = { bytes: Uint8Array.from([7, 7]), mime: 'application/octet-stream' };
      gateway.files.set('hdri:sunset_x', file);
      await expect(useCase.download('hdri', 'sunset_x', null)).resolves.toEqual({ ok: true, value: file });
      expect(gateway.callsTo('download')[0].args).toEqual(['hdri', 'sunset_x', '1k']);
    });

    it('passes 2k through', async () => {
      const { gateway, useCase } = setup();
      gateway.files.set('hdri:sunset_x', { bytes: new Uint8Array(1), mime: 'x' });
      await useCase.download('hdri', 'sunset_x', '2k');
      expect(gateway.callsTo('download')[0].args).toEqual(['hdri', 'sunset_x', '2k']);
    });

    it.each([['gizmo', 'ArmChair_01', null], [null, 'ArmChair_01', null], ['model', '../x', null], ['model', null, null], ['model', 'ArmChair_01', '4k']])('refuses kind %j id %j res %j with 400 and no code', async (kind, id, res) => {
      const { gateway, useCase } = setup();
      await expect(useCase.download(kind, id, res)).resolves.toEqual({ ok: false, status: 400, body: { error: 'That download is not valid.' } });
      expect(gateway.calls).toEqual([]);
    });
  });

  describe('failures', () => {
    it('keeps the status and sentence of a PhError, with the code failed', async () => {
      const { gateway, logger, useCase } = setup();
      gateway.failNext('list', new PhError(429, 'Poly Haven asked us to slow down. Try again in a few minutes.'));
      await expect(useCase.assets('models', null, null, null, null)).resolves.toEqual({ ok: false, status: 429, body: { error: 'Poly Haven asked us to slow down. Try again in a few minutes.', code: 'failed' } });
      expect(logger.entries).toEqual([]);
    });

    it('marks a 503 as offline', async () => {
      const { gateway, useCase } = setup();
      gateway.failNext('item', new PhError(503, 'Poly Haven cannot be reached right now.'));
      await expect(useCase.info('models', 'ArmChair_01')).resolves.toEqual({ ok: false, status: 503, body: { error: 'Poly Haven cannot be reached right now.', code: 'offline' } });
    });

    it('logs any other error and answers a plain 500 that leaks nothing', async () => {
      const { gateway, logger, useCase } = setup();
      gateway.failNext('download', new Error('ECONNRESET 10.0.0.5'));
      const r = await useCase.download('model', 'ArmChair_01', null);
      expect(r).toEqual({ ok: false, status: 500, body: { error: 'Something went wrong fetching from Poly Haven.', code: 'failed' } });
      expect(logger.of('error')[0].message).toContain('ECONNRESET');
    });
  });
});
