import { describe, expect, it } from 'vitest';
import type { TrayNotice } from '@/core/components/ui/notice-tray.model';
import { expiryOf, pickTray, rankOf } from '@/core/utils/notice-queue.utils';

const n = (id: string, over: Partial<TrayNotice> = {}): TrayNotice => ({
  id,
  severity: 'info',
  title: id,
  ...over,
});
const ids = (list: readonly TrayNotice[]) => list.map((x) => x.id);

describe('rankOf', () => {
  it('puts critical first, then answers to the person, then warnings, then the rest', () => {
    expect(rankOf(n('a', { severity: 'critical' }))).toBeLessThan(
      rankOf(n('b', { severity: 'info', reply: true })),
    );
    expect(rankOf(n('b', { severity: 'info', reply: true }))).toBeLessThan(
      rankOf(n('c', { severity: 'warning' })),
    );
    expect(rankOf(n('c', { severity: 'warning' }))).toBeLessThan(rankOf(n('d')));
    expect(rankOf(n('d', { severity: 'success' }))).toBe(rankOf(n('e')));
  });
});

describe('pickTray', () => {
  it('shows one row when the connection and the plan sync both say the server is offline (the sync one wins: it says what happens to the changes)', () => {
    const stale = n('connection:stale', { severity: 'warning', key: 'connection' });
    const sync = n('sync:offline', { severity: 'warning', key: 'connection', weight: 10 });
    const pick = pickTray([stale, sync]);
    expect(pick.top?.id).toBe('sync:offline');
    expect(pick.rest).toEqual([]);
  });

  it('shows nothing and lists nothing for no notices', () => {
    expect(pickTray([])).toEqual({ top: null, rest: [] });
  });

  it('shows the most urgent notice and keeps the others in priority order', () => {
    const out = pickTray([
      n('info'),
      n('warn', { severity: 'warning' }),
      n('leak', { severity: 'critical' }),
      n('scene', { severity: 'success', reply: true }),
    ]);
    expect(out.top?.id).toBe('leak');
    expect(ids(out.rest)).toEqual(['scene', 'warn', 'info']);
  });

  it('orders inside a rank by weight, then the newer, then the id', () => {
    const out = pickTray([
      n('b', { severity: 'warning', at: 1 }),
      n('c', { severity: 'warning', at: 5 }),
      n('a', { severity: 'warning', at: 5 }),
      n('w', { severity: 'warning', weight: 0, at: 0 }),
    ]);
    expect([out.top?.id, ...ids(out.rest)]).toEqual(['w', 'a', 'c', 'b']);
  });

  it('shows one notice once: of two with the same key the higher ranked stays', () => {
    const out = pickTray([
      n('stale', { key: 'connection', severity: 'warning' }),
      n('down', { key: 'connection', severity: 'critical' }),
    ]);
    expect(out.top?.id).toBe('down');
    expect(out.rest).toEqual([]);
  });

  it('lets a quiet notice wait behind the chip instead of taking the row', () => {
    const quiet = n('health', { quiet: true });
    expect(pickTray([quiet])).toEqual({ top: null, rest: [quiet] });
    const out = pickTray([quiet, n('update', { weight: 60 })]);
    expect(out.top?.id).toBe('update');
    expect(ids(out.rest)).toEqual(['health']);
  });

  it('leaves out what the person closed for this session', () => {
    const out = pickTray(
      [n('health', { quiet: true }), n('twin', { quiet: true })],
      new Set(['health']),
    );
    expect(ids(out.rest)).toEqual(['twin']);
  });

  it('never has two expanded rows: everything but the top is in rest', () => {
    const out = pickTray([n('a'), n('b'), n('c')]);
    expect(out.top).not.toBeNull();
    expect(out.rest).toHaveLength(2);
  });
});

describe('expiryOf', () => {
  it('never expires a critical notice, whatever the source says', () => {
    expect(expiryOf(n('a', { severity: 'critical', ttl: 5000 }))).toBeNull();
  });

  it('expires a calm notice after its ttl and only when it has one', () => {
    expect(expiryOf(n('a', { ttl: 8000 }))).toBe(8000);
    expect(expiryOf(n('b', { severity: 'warning', ttl: 10_000 }))).toBe(10_000);
    expect(expiryOf(n('c'))).toBeNull();
    expect(expiryOf(n('d', { ttl: 0 }))).toBeNull();
    expect(expiryOf(null)).toBeNull();
  });
});
