import { describe, expect, it } from 'vitest';
import {
  ARTWORK_PATH,
  MEDIA_PLAYER_ENTITY,
  artworkPathOf,
} from '@/features/devices/domain/media-artwork.utils';

const withPicture = (entity_picture: unknown) => ({ attributes: { entity_picture } });

describe('MEDIA_PLAYER_ENTITY', () => {
  it('accepts media players only', () => {
    expect(MEDIA_PLAYER_ENTITY.test('media_player.living_room_tv')).toBe(true);
    for (const bad of ['camera.a', 'media_player.', 'media_player.A', 'media_player.a/b'])
      expect(MEDIA_PLAYER_ENTITY.test(bad)).toBe(false);
  });
});

describe('ARTWORK_PATH', () => {
  it('accepts the two proxies with an optional plain query', () => {
    expect(ARTWORK_PATH.test('/api/image_proxy/media_player.tv?token=a&cache=1')).toBe(true);
    expect(ARTWORK_PATH.test('/api/media_player_proxy/media_player.tv')).toBe(true);
  });

  it.each([
    '/api/states/light.a',
    'http://x/api/image_proxy/a',
    '/api/image_proxy/a/b',
    '/api/image_proxy/',
    '/api/image_proxy/a?x=<',
  ])('refuses %s', (p) => expect(ARTWORK_PATH.test(p)).toBe(false));
});

describe('artworkPathOf', () => {
  it('returns an allowed picture path', () => {
    expect(artworkPathOf(withPicture('/api/image_proxy/media_player.tv?token=a'))).toBe(
      '/api/image_proxy/media_player.tv?token=a',
    );
  });

  it.each([
    ['a path outside the proxies', withPicture('/local/x.png')],
    ['a picture that is not text', withPicture(3)],
    ['no picture', { attributes: {} }],
    ['no attributes', {}],
    ['null attributes', { attributes: null }],
    ['null', null],
    ['text', 'x'],
  ])('returns undefined for %s', (_n, state) => expect(artworkPathOf(state)).toBeUndefined());
});
