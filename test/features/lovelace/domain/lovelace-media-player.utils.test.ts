import { expect, test } from 'vitest';
import {
  artGradient,
  artUrlOf,
  choiceList,
  clockText,
  groupSize,
  livePosition,
  mediaCaps,
  MEDIA_FEATURE,
  nextRepeat,
  phaseOf,
  progressFraction,
  repeatOf,
  safeImageUrl,
  seekTarget,
  trackOf,
  volumeOf,
} from '@/features/lovelace/domain/lovelace-media-player.utils';

const st = (state: string, attributes: Record<string, unknown> = {}) => ({
  entity_id: 'media_player.x',
  state,
  attributes,
});

test('the feature bitmask says what the player can do', () => {
  const full = mediaCaps(
    MEDIA_FEATURE.PAUSE |
      MEDIA_FEATURE.SEEK |
      MEDIA_FEATURE.VOLUME_SET |
      MEDIA_FEATURE.SELECT_SOURCE |
      MEDIA_FEATURE.SHUFFLE_SET,
  );
  expect(full).toMatchObject({
    pause: true,
    seek: true,
    volumeSet: true,
    source: true,
    shuffle: true,
    next: false,
    previous: false,
    repeat: false,
    mute: false,
  });
  expect(mediaCaps(0).seek).toBe(false);
  expect(mediaCaps(908223)).toMatchObject({
    seek: true,
    next: true,
    previous: true,
    repeat: true,
    grouping: true,
    soundMode: true,
    turnOff: true,
  });
});

test('a missing or broken bitmask means every control is offered', () => {
  for (const f of [undefined, null, 'x', NaN]) expect(mediaCaps(f).seek, String(f)).toBe(true);
});

test('states map to a phase; buffering counts as playing', () => {
  expect(phaseOf(st('playing'))).toBe('playing');
  expect(phaseOf(st('buffering'))).toBe('playing');
  expect(phaseOf(st('paused'))).toBe('paused');
  for (const s of ['idle', 'on', 'standby']) expect(phaseOf(st(s))).toBe('idle');
  expect(phaseOf(st('off'))).toBe('off');
  expect(phaseOf(st('unavailable'))).toBe('unavailable');
  expect(phaseOf(undefined)).toBe('unavailable');
});

test('the track is read from the attributes, trimmed, numbers finite', () => {
  const t = trackOf(
    st('playing', {
      media_title: '  Song ',
      media_artist: 'A',
      media_album_name: 'B',
      media_duration: '243',
      media_position: 96,
      media_position_updated_at: '2026-01-01T00:00:00Z',
    }),
  );
  expect(t).toMatchObject({
    title: 'Song',
    artist: 'A',
    album: 'B',
    duration: 243,
    position: 96,
    updatedAt: Date.parse('2026-01-01T00:00:00Z'),
  });
  expect(trackOf(undefined)).toMatchObject({
    title: '',
    duration: null,
    position: null,
    updatedAt: null,
  });
  expect(
    trackOf(
      st('playing', {
        media_duration: 0,
        media_position: 'abc',
        media_position_updated_at: 'nope',
      }),
    ),
  ).toMatchObject({ duration: null, position: null, updatedAt: null });
  expect(trackOf(st('playing', { media_channel: 'Radio 1' })).title).toBe('Radio 1');
});

test('the live position adds the time since Home Assistant wrote it, only while playing', () => {
  const base = { position: 96, updatedAt: 1_000_000, duration: 243 };
  expect(livePosition(base, 'playing', 1_000_000 + 5000)).toBe(101);
  expect(livePosition(base, 'paused', 1_000_000 + 5000)).toBe(96);
  expect(livePosition(base, 'idle', 1_000_000 + 5000)).toBe(96);
});

test('the live position is clamped to the track and never runs backwards', () => {
  expect(livePosition({ position: 240, updatedAt: 0, duration: 243 }, 'playing', 60_000)).toBe(243);
  expect(livePosition({ position: 96, updatedAt: 5000, duration: 243 }, 'playing', 1000)).toBe(96);
  expect(livePosition({ position: 96, updatedAt: null, duration: 243 }, 'playing', 99_999)).toBe(
    96,
  );
  expect(livePosition({ position: null, updatedAt: 0, duration: 243 }, 'playing', 1000)).toBeNull();
  expect(livePosition({ position: 10, updatedAt: 0, duration: null }, 'playing', 4000)).toBe(14);
  expect(livePosition({ position: -3, updatedAt: null, duration: 100 }, 'paused', 0)).toBe(0);
});

test('progress is a fraction of the duration', () => {
  expect(progressFraction(96, 243)).toBeCloseTo(0.395, 3);
  expect(progressFraction(300, 243)).toBe(1);
  expect(progressFraction(null, 243)).toBe(0);
  expect(progressFraction(10, null)).toBe(0);
  expect(progressFraction(10, 0)).toBe(0);
});

test('times read as m:ss or h:mm:ss', () => {
  expect(clockText(0)).toBe('0:00');
  expect(clockText(7)).toBe('0:07');
  expect(clockText(187.9)).toBe('3:07');
  expect(clockText(3729)).toBe('1:02:09');
  expect(clockText(null)).toBe('');
  expect(clockText(-1)).toBe('');
  expect(clockText(NaN)).toBe('');
});

test('a seek lands on a whole second inside the track', () => {
  expect(seekTarget(0.75, 243)).toBe(182);
  expect(seekTarget(1.4, 243)).toBe(243);
  expect(seekTarget(-1, 243)).toBe(0);
  expect(seekTarget(0.5, -5)).toBe(0);
});

test('only safe image addresses are used', () => {
  expect(safeImageUrl('/api/media_player_proxy/media_player.x?token=1&cache=2')).toBe(
    '/api/media_player_proxy/media_player.x?token=1&cache=2',
  );
  expect(safeImageUrl('https://x.test/a.jpg')).toBe('https://x.test/a.jpg');
  expect(safeImageUrl('data:image/png;base64,AAAA')).toBe('data:image/png;base64,AAAA');
  for (const bad of [
    '//evil.test/a.jpg',
    'javascript:alert(1)',
    'data:text/html,<b>',
    'file:///etc/passwd',
    '',
    '   ',
    5,
    null,
    'x'.repeat(5000),
  ])
    expect(safeImageUrl(bad), String(bad)).toBeNull();
});

test('the local artwork copy wins over the remote picture', () => {
  expect(artUrlOf(st('playing', { entity_picture: '/a', entity_picture_local: '/b' }))).toBe('/b');
  expect(
    artUrlOf(st('playing', { entity_picture: '/a', entity_picture_local: 'javascript:1' })),
  ).toBe('/a');
  expect(artUrlOf(st('playing', {}))).toBeNull();
  expect(artUrlOf(undefined)).toBeNull();
});

test('the generated gradient is stable and differs per seed', () => {
  expect(artGradient('abc')).toEqual(artGradient('abc'));
  expect(artGradient('abc').css).not.toBe(artGradient('abd').css);
  expect(artGradient('').css).toContain('linear-gradient');
});

test('repeat cycles off, all, one', () => {
  expect(nextRepeat('off')).toBe('all');
  expect(nextRepeat('all')).toBe('one');
  expect(nextRepeat('one')).toBe('off');
  expect(nextRepeat(undefined)).toBe('all');
  expect(repeatOf('weird')).toBe('off');
});

test('choice lists are cleaned, capped and keep the current one', () => {
  expect(choiceList(['A', 'B', 'B', ' ', 'C'], 'A', 5)).toEqual({
    list: ['A', 'B', 'C'],
    current: 'A',
  });
  expect(choiceList(['A', 'B', 'C', 'D'], 'D', 2)).toEqual({ list: ['A', 'D'], current: 'D' });
  expect(choiceList(undefined, 'x', 3)).toEqual({ list: [], current: 'x' });
  expect(choiceList(['A'], null, 0).list).toEqual([]);
});

test('group size counts members only when grouped', () => {
  expect(groupSize(st('playing', { group_members: ['a', 'b', 'c'] }))).toBe(3);
  expect(groupSize(st('playing', { group_members: ['a'] }))).toBe(0);
  expect(groupSize(st('playing'))).toBe(0);
});

test('volume is clamped to 0..1 or null', () => {
  expect(volumeOf(st('playing', { volume_level: 0.42 }))).toBe(0.42);
  expect(volumeOf(st('playing', { volume_level: 7 }))).toBe(1);
  expect(volumeOf(st('playing', {}))).toBeNull();
});
