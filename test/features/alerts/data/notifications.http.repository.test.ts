import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { FakeHomeScope } from '@test/core/services/home-assistant/home-scope.fake';
import { bindHomeScope } from '@/core/services/home-assistant/ha-home.utils';
import { NotificationsHttpRepository } from '@/features/alerts/data/notifications.http.repository';
import { makeNotification } from '@test/features/alerts/domain/notification.fixture';

const realFetch = globalThis.fetch;

function stubFetch(answer: () => Response): string[] {
  const urls: string[] = [];
  globalThis.fetch = (async (url: RequestInfo | URL) => {
    urls.push(String(url));
    return answer();
  }) as typeof fetch;
  return urls;
}

beforeEach(() => bindHomeScope(new FakeHomeScope(null)));
afterEach(() => {
  globalThis.fetch = realFetch;
  bindHomeScope(null);
});

describe('NotificationsHttpRepository.list', () => {
  it('returns the notifications of the route', async () => {
    const list = [makeNotification()];
    const urls = stubFetch(() => Response.json({ notifications: list }));
    await expect(new NotificationsHttpRepository().list(false)).resolves.toEqual(list);
    expect(urls).toEqual(['/api/ha/notifications']);
  });

  it('treats a stale list (stale, staleAt) as a normal list', async () => {
    const list = [makeNotification()];
    stubFetch(() => Response.json({ notifications: list, stale: true, staleAt: 1_700_000_000_000 }));
    await expect(new NotificationsHttpRepository().list(false)).resolves.toEqual(list);
  });

  it('asks for a fresh answer with ?fresh=1', async () => {
    const urls = stubFetch(() => Response.json({ notifications: [] }));
    await new NotificationsHttpRepository().list(true);
    expect(urls).toEqual(['/api/ha/notifications?fresh=1']);
  });

  it('is null when the route says Home Assistant cannot be asked', async () => {
    stubFetch(() => Response.json({ notifications: [], error: true }));
    await expect(new NotificationsHttpRepository().list(false)).resolves.toBeNull();
  });

  it('is null for a failed status or a reply without a list', async () => {
    stubFetch(() => Response.json({ error: 'x' }, { status: 502 }));
    await expect(new NotificationsHttpRepository().list(false)).resolves.toBeNull();
    stubFetch(() => Response.json({}));
    await expect(new NotificationsHttpRepository().list(false)).resolves.toBeNull();
  });

  it('rejects when the route cannot be reached', async () => {
    globalThis.fetch = (async () => {
      throw new Error('offline');
    }) as typeof fetch;
    await expect(new NotificationsHttpRepository().list(false)).rejects.toThrow('offline');
  });
});
