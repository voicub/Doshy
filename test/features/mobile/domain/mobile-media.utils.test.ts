import assert from 'node:assert/strict';
import { test } from 'vitest';
import type { HAState } from '@/features/devices/domain/ha-state.model';
import { mediaClock, mmss } from '@/features/mobile/domain/mobile-media.utils';

const at = '2026-01-01T12:00:00.000Z';
const t0 = Date.parse(at);
const player = (state: string, extra: Record<string, unknown> = {}): HAState =>
  ({
    entity_id: 'media_player.tv',
    state,
    attributes: {
      media_duration: 200,
      media_position: 50,
      media_position_updated_at: at,
      ...extra,
    },
  }) as unknown as HAState;

test('a playing track advances from the time Home Assistant reported', () => {
  const c = mediaClock(player('playing'), t0 + 30_000);
  assert.equal(c?.position, 80);
  assert.equal(c?.fraction, 0.4);
});

test('a paused track stays where it was', () => {
  assert.equal(mediaClock(player('paused'), t0 + 30_000)?.position, 50);
});

test('the position never passes the end or runs backwards', () => {
  assert.equal(mediaClock(player('playing'), t0 + 999_000)?.fraction, 1);
  assert.equal(mediaClock(player('playing'), t0 - 5_000)?.position, 50);
});

test('without a duration there is no clock', () => {
  assert.equal(mediaClock(player('playing', { media_duration: undefined }), t0), null);
  assert.equal(mediaClock(undefined, t0), null);
});

test('a missing position counts from the start', () => {
  assert.equal(mediaClock(player('paused', { media_position: undefined }), t0)?.position, 0);
});

test('time reads m:ss, and h:mm:ss from an hour', () => {
  assert.equal(mmss(0), '0:00');
  assert.equal(mmss(187.9), '3:07');
  assert.equal(mmss(3729), '1:02:09');
  assert.equal(mmss(-4), '0:00');
  assert.equal(mmss(Number.NaN), '0:00');
});
