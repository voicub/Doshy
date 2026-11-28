import { afterEach, describe, expect, it } from 'vitest';
import { FakeHomeScope } from '@test/core/services/home-assistant/home-scope.fake';
import { bindHomeScope } from '@/core/services/home-assistant/ha-home.utils';
import { mediaImageUrl } from '@/features/devices/domain/media-image-url.utils';

afterEach(() => bindHomeScope(null));

describe('mediaImageUrl', () => {
  it('names only the entity without a home or a version', () => {
    expect(mediaImageUrl('media_player.tv')).toBe('/api/ha/media-image?entity=media_player.tv');
  });

  it('adds the version, encoded', () => {
    expect(mediaImageUrl('media_player.tv', '/api/img?a=1&b=2')).toBe(
      '/api/ha/media-image?entity=media_player.tv&v=%2Fapi%2Fimg%3Fa%3D1%26b%3D2',
    );
  });

  it('ignores an empty version', () => {
    expect(mediaImageUrl('media_player.tv', '')).not.toContain('&v=');
  });

  it('names the home on screen', () => {
    bindHomeScope(new FakeHomeScope('abc'));
    expect(mediaImageUrl('media_player.tv')).toBe(
      '/api/ha/media-image?entity=media_player.tv&home=abc',
    );
    expect(mediaImageUrl('media_player.tv', 'x')).toBe(
      '/api/ha/media-image?entity=media_player.tv&v=x&home=abc',
    );
  });

  it('names no home for the main home', () => {
    bindHomeScope(new FakeHomeScope(null));
    expect(mediaImageUrl('media_player.tv')).not.toContain('home=');
  });
});
