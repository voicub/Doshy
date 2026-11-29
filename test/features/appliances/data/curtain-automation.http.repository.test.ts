import { afterEach, describe, expect, it, vi } from 'vitest';
import { CurtainAutomationHttpRepository } from '@/features/appliances/data/curtain-automation.http.repository';

const wire = {
  running: true,
  off: false,
  haConfigured: true,
  items: { c1: { at: 5, action: 'open', why: 'Open again' }, c2: { at: 'x' } },
};

describe('CurtainAutomationHttpRepository', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('reads the status of the dawn rule and drops items that are not notes', async () => {
    const fetchMock = vi.fn(async () => Response.json(wire));
    vi.stubGlobal('fetch', fetchMock);
    const status = await new CurtainAutomationHttpRepository().status();
    expect(status).toEqual({ running: true, off: false, haConfigured: true, items: { c1: { at: 5, action: 'open', why: 'Open again' } } });
    expect(fetchMock.mock.calls[0]).toMatchObject(['/api/automation/curtains', { cache: 'no-store' }]);
  });

  it('is undefined when the server refuses, cannot be reached or says something odd', async () => {
    const repo = new CurtainAutomationHttpRepository();
    vi.stubGlobal('fetch', async () => new Response('no', { status: 500 }));
    expect(await repo.status()).toBeUndefined();
    vi.stubGlobal('fetch', async () => Response.json({ items: {} }));
    expect(await repo.status()).toBeUndefined();
    vi.stubGlobal('fetch', async () => {
      throw new Error('offline');
    });
    expect(await repo.status()).toBeUndefined();
  });
});
