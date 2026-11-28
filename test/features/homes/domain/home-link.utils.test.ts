import { describe, expect, it } from 'vitest';
import { homeHref, roomFromSearch } from '@/features/homes/domain/home-link.utils';

describe('homeHref', () => {
  it('points at the home plan, or at one plan', () => {
    expect(homeHref(null)).toBe('/');
    expect(homeHref(7)).toBe('/?plan=7');
  });

  it('opens a room on its own, only when its id is a plain one', () => {
    expect(homeHref(7, 'kitchen')).toBe('/?plan=7&room=kitchen');
    expect(homeHref(null, 'a.b:c-1')).toBe('/?room=a.b%3Ac-1');
    expect(homeHref(null, 'a b')).toBe('/');
    expect(homeHref(null, '')).toBe('/');
    expect(homeHref(null, 'x'.repeat(65))).toBe('/');
  });

  it('inside Home Assistant asks for the embedded scene and names the room by its name', () => {
    expect(homeHref(3, 'kitchen', { embed: true, roomName: 'Kitchen' })).toBe(
      '/?plan=3&embed=1&interactive=1&view=room%3AKitchen',
    );
    expect(homeHref(null, undefined, { embed: true })).toBe('/?embed=1&interactive=1');
  });

  it('cuts a long room name', () => {
    const href = homeHref(null, undefined, { embed: true, roomName: 'x'.repeat(200) });
    expect(new URLSearchParams(href.slice(2)).get('view')).toBe(`room:${'x'.repeat(80)}`);
  });
});

describe('roomFromSearch', () => {
  it('reads the room of an address', () => {
    expect(roomFromSearch('?plan=3&room=kitchen')).toBe('kitchen');
  });

  it.each(['', '?room=', '?room=a b', '?room=<script>', `?room=${'x'.repeat(65)}`, '?plan=1'])(
    'is null for %j',
    (search) => {
      expect(roomFromSearch(search)).toBeNull();
    },
  );
});
