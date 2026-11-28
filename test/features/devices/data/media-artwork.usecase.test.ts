import { beforeEach, describe, expect, it } from 'vitest';
import { FakeHomeAssistantService } from '@test/core/services/home-assistant/home-assistant.service.fake';
import { MediaArtworkUseCase } from '@/features/devices/data/media-artwork.usecase';

const ask = (entity: string) => new Request(`http://doshy.test/api/ha/media-image?entity=${entity}&home=abc123def4`);
const state = (entity_picture?: unknown) =>
  Response.json({ entity_id: 'media_player.tv', state: 'playing', attributes: { entity_picture } });
const PROXY = '/api/media_player_proxy/media_player.tv?token=abc&cache=1';

let ha: FakeHomeAssistantService;
let useCase: MediaArtworkUseCase;
let paths: string[];

beforeEach(() => {
  ha = new FakeHomeAssistantService();
  paths = [];
  useCase = new MediaArtworkUseCase(ha);
  ha.fetch = async (path) => {
    paths.push(path);
    return path.startsWith('states/')
      ? state(PROXY)
      : new Response('img', { headers: { 'content-type': 'image/jpeg' } });
  };
});

describe('MediaArtworkUseCase.artwork', () => {
  it.each(['', 'camera.a', 'media_player.', 'media_player.A'])('refuses entity "%s"', async (e) => {
    expect(await useCase.artwork(ask(e))).toEqual({ kind: 'invalid' });
    expect(paths).toEqual([]);
  });

  it('resolves the home from the query and follows only the proxy path under /api', async () => {
    const out = await useCase.artwork(ask('media_player.tv'));
    expect(ha.callsTo('resolve')[0].args[1]).toEqual({ fromQuery: true });
    expect(paths).toEqual(['states/media_player.tv', 'media_player_proxy/media_player.tv?token=abc&cache=1']);
    expect(out.kind).toBe('image');
    if (out.kind === 'image') {
      expect(out.type).toBe('image/jpeg');
      expect(await new Response(out.body).text()).toBe('img');
    }
  });

  it.each([
    ['no picture', undefined],
    ['a picture that is not text', 5],
    ['an absolute url', 'http://evil.test/api/image_proxy/x'],
    ['a path outside the proxies', '/api/states/light.a'],
    ['a traversal', '/api/image_proxy/../states'],
    ['a protocol relative url', '//evil.test/api/image_proxy/x'],
  ])('answers missing for %s and never fetches it', async (_n, picture) => {
    ha.fetch = async (path) => (paths.push(path), state(picture));
    expect(await useCase.artwork(ask('media_player.tv'))).toEqual({ kind: 'missing' });
    expect(paths).toEqual(['states/media_player.tv']);
  });

  it('answers missing when the state is unknown to Home Assistant', async () => {
    ha.fetch = async () => new Response('', { status: 404 });
    expect(await useCase.artwork(ask('media_player.tv'))).toEqual({ kind: 'missing' });
  });

  it('answers missing when the picture is not ok or not an image', async () => {
    ha.fetch = async (p) => (p.startsWith('states/') ? state(PROXY) : new Response('x', { status: 500 }));
    expect(await useCase.artwork(ask('media_player.tv'))).toEqual({ kind: 'missing' });
    ha.fetch = async (p) =>
      p.startsWith('states/') ? state(PROXY) : new Response('<html>', { headers: { 'content-type': 'text/html' } });
    expect(await useCase.artwork(ask('media_player.tv'))).toEqual({ kind: 'missing' });
  });

  it('lets an unknown home propagate', async () => {
    ha.resolveError = new Error('unknown home');
    await expect(useCase.artwork(ask('media_player.tv'))).rejects.toThrow('unknown home');
  });
});
