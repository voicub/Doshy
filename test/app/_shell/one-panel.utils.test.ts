import { describe, expect, it } from 'vitest';
import {
  newestOpen,
  openPanels,
  othersOf,
  type OpenState,
  type PanelKey,
} from '@/app/_shell/one-panel.utils';

const set = (...k: PanelKey[]) => new Set<PanelKey>(k);

const closed: OpenState = {
  menu: false,
  house: false,
  plans: false,
  live: false,
  stats: false,
  energy: false,
  inbox: false,
  media: false,
  cal: false,
  roomSheet: false,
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
    expect(newestOpen(set(), set('menu', 'catalog'))).toBe('catalog');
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
});
