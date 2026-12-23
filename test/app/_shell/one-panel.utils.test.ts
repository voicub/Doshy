import { describe, expect, it } from 'vitest';
import {
  EDGE,
  escapeAction,
  escapeTarget,
  newestOpen,
  nextOrder,
  openPanels,
  othersOf,
  type OpenState,
  type PanelKey,
} from '@/app/_shell/one-panel.utils';

const set = (...k: PanelKey[]) => new Set<PanelKey>(k);

const closed: OpenState = {
  tools: false,
  scene: false,
  house: false,
  plans: false,
  live: false,
  stats: false,
  energy: false,
  inbox: false,
  media: false,
  cal: false,
  roomSheet: false,
  layers: false,
  history: false,
  sky: false,
  map: false,
  mobile: false,
  left: false,
  catalog: false,
  device: false,
  camera: false,
  curtain: false,
};

describe('newestOpen', () => {
  it('names nothing when nothing new opened', () => {
    expect(newestOpen(set('stats'), set('stats'))).toBeNull();
    expect(newestOpen(set('stats'), set())).toBeNull();
    expect(newestOpen(set(), set())).toBeNull();
  });

  it('lets the panel opened last win over the one already open', () => {
    expect(newestOpen(set('stats'), set('stats', 'left'))).toBe('left');
    expect(othersOf(set('stats', 'left'), 'left')).toEqual(['stats']);
  });

  it('picks the last one listed when several open at once', () => {
    expect(newestOpen(set(), set('tools', 'catalog'))).toBe('catalog');
  });

  it('does not count a panel that stays open while another closes', () => {
    expect(newestOpen(set('stats', 'left'), set('left'))).toBeNull();
  });
});

describe('openPanels', () => {
  it('is empty when every panel is closed', () => {
    expect(openPanels(closed).size).toBe(0);
  });

  it('lists the open panels under their keys', () => {
    const open = openPanels({ ...closed, plans: true, cal: true, left: true, curtain: true });
    expect([...open].sort()).toEqual(['calendar', 'curtain', 'left', 'plans']);
  });

  it('counts the house sheet only in the Live view', () => {
    expect(openPanels({ ...closed, house: true, live: false }).has('house')).toBe(false);
    expect(openPanels({ ...closed, house: true, live: true }).has('house')).toBe(true);
  });

  it('counts the Rack panel only in the Live view, and it shares the right edge with the stats panel', () => {
    expect(openPanels({ ...closed, rack: true, live: false }).size).toBe(0);
    const open = openPanels({ ...closed, rack: true, stats: true, live: true });
    expect([...open].sort()).toEqual(['rack', 'stats']);
    expect(othersOf(open, 'rack', false)).toEqual(['stats']);
  });

  it('counts the Layers sheet and the time bar only in the Live view', () => {
    expect(openPanels({ ...closed, layers: true, history: true, live: false }).size).toBe(0);
    expect([...openPanels({ ...closed, layers: true, history: true, live: true })]).toEqual([
      'layers',
      'history',
    ]);
  });

  it('lists the full-screen layers', () => {
    expect([...openPanels({ ...closed, sky: true, map: true, mobile: true })]).toEqual([
      'sky',
      'map',
      'mobile',
    ]);
  });
});

describe('one panel per edge', () => {
  it('on a compact screen every panel shares one room', () => {
    expect(othersOf(set('stats', 'left', 'tools'), 'tools', true).sort()).toEqual([
      'left',
      'stats',
    ]);
  });

  it('on a regular screen only the panels of the same edge make room', () => {
    const open = set('left', 'catalog', 'stats', 'calendar', 'device');
    expect(othersOf(open, 'catalog', false)).toEqual(['left']);
    expect(othersOf(open, 'calendar', false)).toEqual(['stats']);
    expect(othersOf(open, 'device', false)).toEqual([]);
  });

  it('the two right slide-overs that used to overlap now exclude each other', () => {
    expect(othersOf(set('roomSheet', 'stats', 'layers'), 'stats', false).sort()).toEqual([
      'layers',
      'roomSheet',
    ]);
  });

  it('the House now card is a right panel on a regular screen and shares the room on a compact one', () => {
    expect(othersOf(set('house', 'stats', 'left'), 'house', false)).toEqual(['stats']);
    expect(othersOf(set('house', 'stats', 'left'), 'house', true).sort()).toEqual([
      'left',
      'stats',
    ]);
  });

  it('the Scene popover and the Tools popover exclude each other, and the Scene popover leaves the right edge alone', () => {
    expect(othersOf(set('scene', 'tools', 'stats'), 'scene', false)).toEqual(['tools']);
    expect(openPanels({ ...closed, scene: true }).has('scene')).toBe(true);
  });

  it('the time bar and the full-screen layers never close a panel, on either layout', () => {
    for (const compact of [true, false]) {
      expect(othersOf(set('left', 'history', 'map'), 'history', compact)).toEqual([]);
      expect(othersOf(set('left', 'history', 'map'), 'map', compact)).toEqual([]);
      expect(othersOf(set('left', 'history', 'map'), 'left', compact)).toEqual([]);
    }
  });

  it('gives every panel an edge', () => {
    const keys = Object.keys(EDGE) as PanelKey[];
    expect(keys).toHaveLength(21);
    expect(new Set(keys.map((k) => EDGE[k]))).toEqual(
      new Set(['left', 'right', 'sheet', 'card', 'bottom', 'full']),
    );
  });
});

describe('Esc order', () => {
  it('closes the panel opened last', () => {
    const order = nextOrder(nextOrder([], set('left')), set('left', 'stats'));
    expect(order).toEqual(['left', 'stats']);
    expect(escapeTarget(order, set('left', 'stats'))).toBe('stats');
  });

  it('falls back to the one before when the newest closed', () => {
    const order = nextOrder(['left', 'stats'], set('left'));
    expect(order).toEqual(['left']);
    expect(escapeTarget(order, set('left'))).toBe('left');
  });

  it('a panel that reopens goes to the top', () => {
    let order = nextOrder([], set('left', 'stats'));
    order = nextOrder(order, set('stats'));
    order = nextOrder(order, set('stats', 'left'));
    expect(order).toEqual(['stats', 'left']);
    expect(escapeTarget(order, set('stats', 'left'))).toBe('left');
  });

  it('names nothing when nothing is open', () => {
    expect(escapeTarget(['left'], set())).toBeNull();
    expect(escapeTarget([], set())).toBeNull();
  });
});

describe('escapeAction', () => {
  const base = {
    order: ['left', 'stats'] as PanelKey[],
    open: set('left', 'stats'),
    used: false,
    modal: false,
    cinema: false,
    typing: false,
    roomFocused: false,
  };

  it('closes the panel opened last', () => {
    expect(escapeAction(base)).toEqual({ do: 'close', panel: 'stats' });
  });

  it('leaves the key to a modal, to cinema mode and to a menu that used it', () => {
    expect(escapeAction({ ...base, modal: true })).toEqual({ do: 'none' });
    expect(escapeAction({ ...base, cinema: true })).toEqual({ do: 'none' });
    expect(escapeAction({ ...base, used: true })).toEqual({ do: 'none' });
  });

  it('closes the panel also from a field inside it', () => {
    expect(escapeAction({ ...base, typing: true })).toEqual({ do: 'close', panel: 'stats' });
  });

  it('with no panel open it leaves the focused room, not while typing', () => {
    const none = { ...base, order: [], open: set(), roomFocused: true };
    expect(escapeAction(none)).toEqual({ do: 'room' });
    expect(escapeAction({ ...none, typing: true })).toEqual({ do: 'none' });
    expect(escapeAction({ ...none, roomFocused: false })).toEqual({ do: 'none' });
  });

  it('an open panel wins over the focused room', () => {
    expect(escapeAction({ ...base, roomFocused: true })).toEqual({ do: 'close', panel: 'stats' });
  });
});
