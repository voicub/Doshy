import { beforeEach, describe, expect, it, vi } from 'vitest';
import { FakeHomeAssistantService } from '@test/core/services/home-assistant/home-assistant.service.fake';
import { CameraUseCase } from '@/features/devices/data/camera.usecase';
import { MAX_BYTES, etagOf } from '@/features/devices/domain/camera-proxy.utils';

const PIC = new Uint8Array([1, 2, 3, 4]);
const still = (entity: string, headers: Record<string, string> = {}) =>
  new Request(`http://doshy.test/api/ha/camera?entity=${entity}`, { headers });
const jpeg = (init: ResponseInit & { headers?: Record<string, string> } = {}) =>
  new Response(PIC, { ...init, headers: { 'content-type': 'image/jpeg; charset=x', ...init.headers } });

let ha: FakeHomeAssistantService;
let useCase: CameraUseCase;

beforeEach(() => {
  vi.useFakeTimers();
  ha = new FakeHomeAssistantService();
  ha.fetch = async () => jpeg();
  useCase = new CameraUseCase(ha);
});

describe('CameraUseCase.still', () => {
  it.each(['', 'light.a', 'camera.', 'camera.A', 'camera.a/../b'])('refuses entity "%s"', async (e) => {
    expect(await useCase.still(still(e))).toEqual({ kind: 'invalid' });
    expect(ha.callsTo('fetchOf')).toHaveLength(0);
  });

  it('answers the picture with its ETag and the content type without parameters', async () => {
    const paths: string[] = [];
    ha.fetch = async (path) => (paths.push(path), jpeg());
    const out = await useCase.still(still('camera.door'));
    expect(paths).toEqual(['camera_proxy/camera.door']);
    expect(out).toEqual({ kind: 'image', bytes: PIC, type: 'image/jpeg', etag: etagOf(PIC) });
  });

  it('answers notModified when If-None-Match is the ETag of the picture', async () => {
    const out = await useCase.still(still('camera.door', { 'if-none-match': etagOf(PIC) }));
    expect(out).toEqual({ kind: 'notModified', type: 'image/jpeg', etag: etagOf(PIC) });
  });

  it('sends the picture when If-None-Match is another tag', async () => {
    const out = await useCase.still(still('camera.door', { 'if-none-match': '"old"' }));
    expect(out.kind).toBe('image');
  });

  it('limits one camera to one snapshot per gap, with retryAfter in seconds', async () => {
    await useCase.still(still('camera.door'));
    expect(await useCase.still(still('camera.door'))).toEqual({ kind: 'limited', retryAfter: 1 });
    vi.advanceTimersByTime(900);
    expect((await useCase.still(still('camera.door'))).kind).toBe('image');
  });

  it('does not limit another camera', async () => {
    await useCase.still(still('camera.door'));
    expect((await useCase.still(still('camera.garden'))).kind).toBe('image');
  });

  it('keys the limit by home: the same camera name in two homes is two cameras', async () => {
    await useCase.still(still('camera.door', { 'x-doshy-home': 'abc123def4' }));
    expect((await useCase.still(still('camera.door', { 'x-doshy-home': 'fff111eee2' }))).kind).toBe('image');
    expect((await useCase.still(still('camera.door', { 'x-doshy-home': 'abc123def4' }))).kind).toBe('limited');
  });

  it('answers missing for a non image answer', async () => {
    ha.fetch = async () => new Response('<html>', { headers: { 'content-type': 'text/html' } });
    expect(await useCase.still(still('camera.door'))).toEqual({ kind: 'missing' });
  });

  it('answers missing for a non ok answer', async () => {
    ha.fetch = async () => jpeg({ status: 404 });
    expect(await useCase.still(still('camera.door'))).toEqual({ kind: 'missing' });
  });

  it('answers tooLarge when content-length is over the cap', async () => {
    ha.fetch = async () => jpeg({ headers: { 'content-length': String(MAX_BYTES + 1) } });
    expect(await useCase.still(still('camera.door'))).toEqual({ kind: 'tooLarge' });
  });

  it('answers tooLarge when the bytes pass the cap without an announced length', async () => {
    ha.fetch = async () =>
      new Response(new Uint8Array(MAX_BYTES + 1), { headers: { 'content-type': 'image/png' } });
    expect(await useCase.still(still('camera.door'))).toEqual({ kind: 'tooLarge' });
  });
});
