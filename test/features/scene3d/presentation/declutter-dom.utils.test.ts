import { afterEach, describe, expect, it } from 'vitest';
import { FAN_Z } from '@/features/scene3d/domain/declutter-marker.constants';
import type { Placed, Result } from '@/features/scene3d/domain/declutter.utils';
import { hideUnplaced, placeAnchors } from '@/features/scene3d/presentation/declutter-dom.utils';
import { entries } from '@/features/scene3d/presentation/declutter-markers.registry';
import {
  makeDeclutterEntry,
  type FakeEntry,
} from '@test/features/scene3d/presentation/declutter-entry.fixture';

const placed = (id: string, p: Partial<Placed> = {}): Result => ({
  placed: new Map([[id, { id, dx: 0, dy: 0, lx: 0, ly: 0, leader: false, ...p }]]),
  clusters: [],
});

const lay = (fake: FakeEntry, ax: number, ay: number, res: Result, k = 1) => {
  const a = fake.entry.anchor;
  a.x = ax;
  a.y = ay;
  a.ax = ax;
  a.ay = ay;
  a.w = 72;
  a.h = 24;
  a.priority = 30;
  return placeAnchors([fake.entry], [a], res, k);
};

afterEach(() => entries.clear());

describe('placeAnchors', () => {
  it('puts a label at its spot, on top by priority, and shows it', () => {
    const fake = makeDeclutterEntry('a');
    const settling = lay(fake, 100, 50, placed('a', { dx: 10, dy: -4 }));
    expect(settling).toBe(false);
    expect(fake.host.style.transform).toBe('translate3d(110.0px,46.0px,0)');
    expect(fake.host.style.zIndex).toBe('30');
    expect(fake.host.style.visibility).toBe('visible');
    expect(fake.entry.vis).toBe(true);
  });

  it('slides to a new offset by the smoothing share and says it is still settling', () => {
    const fake = makeDeclutterEntry('a');
    lay(fake, 100, 50, placed('a'));
    const settling = lay(fake, 100, 50, placed('a', { dx: 20 }), 0.5);
    expect(fake.entry.sx).toBe(10);
    expect(settling).toBe(true);
    expect(fake.host.style.transform).toBe('translate3d(110.0px,50.0px,0)');
  });

  it('settles once the slide is within a twentieth of a pixel', () => {
    const fake = makeDeclutterEntry('a');
    lay(fake, 100, 50, placed('a'));
    expect(lay(fake, 100, 50, placed('a', { dx: 0.04 }), 1)).toBe(false);
  });

  it('writes nothing to the DOM for a label that did not move', () => {
    const fake = makeDeclutterEntry('a');
    lay(fake, 100, 50, placed('a'));
    fake.host.style.transform = 'untouched';
    lay(fake, 100.03, 50, placed('a'));
    expect(fake.host.style.transform).toBe('untouched');
  });

  it('draws a leader line from a displaced label back to its anchor and removes it when home', () => {
    const fake = makeDeclutterEntry('a');
    lay(fake, 100, 50, placed('a', { dx: 80, leader: true, lx: 100, ly: 50 }));
    expect(fake.host.classes.has('dc-lead')).toBe(true);
    expect(fake.leader.style.display).toBe('');
    expect(fake.line.attrs).toMatchObject({ x1: '100.0', y1: '50.0' });
    expect(fake.dot.attrs).toMatchObject({ cx: '100.0', cy: '50.0' });
    lay(fake, 100, 50, placed('a', { dx: 0, leader: false }));
    expect(fake.host.classes.has('dc-lead')).toBe(false);
    expect(fake.leader.style.display).toBe('none');
  });

  it('keeps a leader hidden when the label still covers its anchor', () => {
    const fake = makeDeclutterEntry('a');
    lay(fake, 100, 50, placed('a', { leader: true, lx: 100, ly: 50 }));
    expect(fake.leader.style.display).toBe('none');
  });

  it('lifts a member of the open cluster above everything and shows it in full', () => {
    const fake = makeDeclutterEntry('a', { cDot: true });
    lay(fake, 100, 50, placed('a', { fan: true }));
    expect(fake.host.style.zIndex).toBe(String(FAN_Z));
    expect(fake.host.classes.has('dc-fan')).toBe(true);
    expect(fake.host.classes.has('dc-dot')).toBe(false);
  });

  it('shows a calm sensor as a dot until it is opened', () => {
    const fake = makeDeclutterEntry('a', { cDot: true });
    lay(fake, 100, 50, placed('a'));
    expect(fake.host.classes.has('dc-dot')).toBe(true);
    fake.entry.cOpen = true;
    lay(fake, 100, 50, placed('a'));
    expect(fake.host.classes.has('dc-open')).toBe(true);
  });

  it('marks a label folded into a closed cluster as not seen', () => {
    const fake = makeDeclutterEntry('a');
    fake.entry.seen = true;
    lay(fake, 100, 50, { placed: new Map(), clusters: [] });
    expect(fake.entry.seen).toBe(false);
  });
});

describe('hideUnplaced', () => {
  it('hides the labels shown last frame that were not placed now and leaves the others', () => {
    const gone = makeDeclutterEntry('gone', { vis: true, seen: false });
    const kept = makeDeclutterEntry('kept', { vis: true, seen: true });
    const idle = makeDeclutterEntry('idle', { vis: false, seen: false });
    for (const f of [gone, kept, idle]) {
      f.host.style.visibility = 'visible';
      entries.add(f.entry);
    }
    hideUnplaced();
    expect(gone.entry.vis).toBe(false);
    expect(gone.host.style.visibility).toBe('hidden');
    expect(gone.leader.style.display).toBe('none');
    expect(kept.host.style.visibility).toBe('visible');
    expect(idle.entry.vis).toBe(false);
  });
});
