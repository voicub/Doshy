import { afterEach, describe, expect, it, vi } from 'vitest';
import { bindFake, resetFakes } from '@test/core/di/container.fake';
import { FakeHomeScope } from '@test/core/services/home-assistant/home-scope.fake';
import { FakeHaStatesRepository } from '@test/features/devices/data/ha-states.http.repository.fake';
import { FakeNotificationsClient } from '@test/features/alerts/domain/notifications.client.fake';
import { FakeNotificationsSeenRepository } from '@test/features/alerts/domain/notifications-seen.repository.fake';
import { makeNotification } from '@test/features/alerts/domain/notification.fixture';
import { ALERTS_TYPES } from '@/features/alerts/domain/alerts.types';
import type { INotificationsClient } from '@/features/alerts/domain/notifications.http.repository.interface';
import type { INotificationsSeenRepository } from '@/features/alerts/domain/notifications-seen.repository.interface';
import { DEVICES_TYPES } from '@/features/devices/domain/devices.types';
import type { IHaStatesRepository } from '@/features/devices/domain/ha-states.repository.interface';

vi.mock(
  '@/core/di/container',
  async () => (await import('@test/core/di/container.fake')).containerModule,
);

const a = makeNotification({ id: 'a', title: 'A' });
const b = makeNotification({ id: 'b', title: 'B' });

async function load(remote = [a], seen: string[] | null = null) {
  vi.resetModules(); // a fresh store per test
  const { bindHomeScope } = await import('@/core/services/home-assistant/ha-home.utils');
  const scope = new FakeHomeScope(null);
  bindHomeScope(scope);
  const client = bindFake<INotificationsClient>(
    ALERTS_TYPES.NotificationsClient,
    new FakeNotificationsClient(remote),
  ) as FakeNotificationsClient;
  const seenRepo = bindFake<INotificationsSeenRepository>(
    ALERTS_TYPES.NotificationsSeenRepository,
    new FakeNotificationsSeenRepository(seen),
  ) as FakeNotificationsSeenRepository;
  const states = bindFake<IHaStatesRepository>(
    DEVICES_TYPES.StatesRepository,
    new FakeHaStatesRepository(),
  ) as FakeHaStatesRepository;
  const store = await import('@/features/alerts/application/inbox.store');
  return { client, seenRepo, states, scope, ...store };
}

afterEach(() => resetFakes());

describe('useInbox.refresh', () => {
  it('lists what Home Assistant says and marks the first read as loaded', async () => {
    const { useInbox } = await load([a, b]);
    await useInbox.getState().refresh();
    expect(useInbox.getState()).toMatchObject({ loaded: true, unavailable: false, toast: null });
    expect(useInbox.getState().notifications.map((n) => n.id)).toEqual(['a', 'b']);
  });

  it('asks for a fresh list only when told to', async () => {
    const { client, useInbox } = await load();
    await useInbox.getState().refresh();
    await useInbox.getState().refresh(true);
    expect(client.callsTo('list').map((c) => c.args[0])).toEqual([false, true]);
  });

  it('toasts a notification that arrives after the first read, not for the first read', async () => {
    const { client, useInbox } = await load([a]);
    await useInbox.getState().refresh();
    client.answer = [a, b];
    await useInbox.getState().refresh();
    expect(useInbox.getState().toast?.id).toBe('b');
  });

  it('does not toast while the notifications tab is open, and marks them seen', async () => {
    const { client, seenRepo, useInbox } = await load([a]);
    await useInbox.getState().refresh();
    useInbox.getState().setOpen(true);
    client.answer = [a, b];
    await useInbox.getState().refresh();
    expect(useInbox.getState().toast).toBeNull();
    expect(seenRepo.seen).toEqual(['a', 'b']);
  });

  it('says it is unavailable when the route cannot answer, and keeps the last list', async () => {
    const { client, useInbox } = await load([a]);
    await useInbox.getState().refresh();
    client.answer = null;
    await useInbox.getState().refresh();
    expect(useInbox.getState()).toMatchObject({ unavailable: true, loaded: true });
    expect(useInbox.getState().notifications.map((n) => n.id)).toEqual(['a']);
  });

  it('says it is unavailable when the request fails', async () => {
    const { client, useInbox } = await load();
    client.failNext('list', new Error('offline'));
    await useInbox.getState().refresh();
    expect(useInbox.getState().unavailable).toBe(true);
  });

  it('starts from what the owner saw last time', async () => {
    const { useInbox } = await load([a, b], ['a']);
    await useInbox.getState().refresh();
    expect(useInbox.getState().seen).toEqual(['a']);
  });
});

describe('another home on screen', () => {
  it('drops the old home notifications and ignores its late answer', async () => {
    const { client, scope, useInbox } = await load([a]);
    await useInbox.getState().refresh();
    const release = client.holdNext('list');
    const late = useInbox.getState().refresh();
    scope.switchTo('other');
    client.answer = [b];
    release();
    await late;
    await vi.waitFor(() =>
      expect(useInbox.getState().notifications.map((n) => n.id)).toEqual(['b']),
    );
    expect(useInbox.getState().toast).toBeNull(); // the first read of a home is a quiet one
  });
});

describe('local notices and toasts', () => {
  it('keeps a local notice first, once per id, and toasts it', async () => {
    const { useInbox } = await load([a]);
    await useInbox.getState().refresh();
    useInbox.getState().addLocal(makeNotification({ id: 'l', title: 'First' }));
    useInbox.getState().addLocal(makeNotification({ id: 'l', title: 'Again' }));
    const { notifications, local, toast } = useInbox.getState();
    expect(notifications.map((n) => n.id)).toEqual(['l', 'a']);
    expect(local).toHaveLength(1);
    expect(toast?.title).toBe('Again');
  });

  it('keeps at most 40 local notices', async () => {
    const { useInbox } = await load();
    for (let i = 0; i < 45; i++) useInbox.getState().addLocal(makeNotification({ id: `l${i}` }));
    expect(useInbox.getState().local).toHaveLength(40);
    expect(useInbox.getState().local[0].id).toBe('l44');
  });

  it('opens a tab, remembers what was seen and clears the toast', async () => {
    const { seenRepo, useInbox } = await load([a]);
    await useInbox.getState().refresh();
    useInbox.getState().addLocal(makeNotification({ id: 'l' }));
    useInbox.getState().openTab('notifications');
    expect(useInbox.getState()).toMatchObject({ open: true, tab: 'notifications', toast: null });
    expect(seenRepo.seen).toEqual(['l', 'a']);
    useInbox.getState().toggle();
    expect(useInbox.getState().open).toBe(false);
  });

  it('does not mark notifications seen when the updates tab opens', async () => {
    const { seenRepo, useInbox } = await load([a]);
    await useInbox.getState().refresh();
    useInbox.getState().openTab('updates');
    expect(seenRepo.callsTo('write')).toHaveLength(0);
  });

  it('counts the notifications not seen yet', async () => {
    const { freshCount, useInbox } = await load([a, b], ['a']);
    await useInbox.getState().refresh();
    expect(freshCount(useInbox.getState())).toBe(1);
  });
});

describe('useInbox.dismiss', () => {
  it('dismisses in Home Assistant, drops the notification and refreshes fresh', async () => {
    const { client, states, useInbox } = await load([a, b]);
    await useInbox.getState().refresh();
    client.answer = [b];
    await useInbox.getState().dismiss(['a']);
    expect(states.callsTo('callService')[0].args[0]).toEqual({
      domain: 'persistent_notification',
      service: 'dismiss',
      data: { notification_id: 'a' },
    });
    expect(useInbox.getState().notifications.map((n) => n.id)).toEqual(['b']);
    expect(client.callsTo('list').at(-1)?.args[0]).toBe(true);
  });

  it('removes a local notice without calling Home Assistant', async () => {
    const { states, useInbox } = await load();
    useInbox.getState().addLocal(makeNotification({ id: 'l' }));
    await useInbox.getState().dismiss(['l']);
    expect(states.callsTo('callService')).toHaveLength(0);
    expect(useInbox.getState().local).toHaveLength(0);
  });

  it('keeps what could not be dismissed and says so', async () => {
    const { states, useInbox } = await load([a, b]);
    await useInbox.getState().refresh();
    states.failNext('callService', new Error('denied'));
    await useInbox.getState().dismiss(['a']);
    expect(useInbox.getState().notifications.map((n) => n.id)).toEqual(['a', 'b']);
    expect(useInbox.getState().error).toBe(
      'Could not dismiss it. Home Assistant did not accept it.',
    );
  });
});
