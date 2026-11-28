import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { IssHttpRepository } from '@/features/sky/data/iss.http.repository';

const NOW = Date.UTC(2026, 10, 27, 22);
const wire = (timestamp: number) => ({ lat: 44, lon: 26, altitudeKm: 420, velocityKmh: 27600, timestamp, footprintKm: 4500 });
const REPLY = { fix: wire(NOW / 1000), prevFix: wire(NOW / 1000 - 30), fetchedAt: NOW };

describe('IssHttpRepository', () => {
  const fetchMock = vi.fn();
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(NOW);
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('has no reading until it was asked', () => {
    expect(new IssHttpRepository().latest()).toBeNull();
  });

  it('reads the route, validates the fixes and remembers the reading', async () => {
    fetchMock.mockResolvedValue(Response.json(REPLY));
    const repo = new IssHttpRepository();
    const reading = await repo.read();
    expect(fetchMock.mock.calls[0][0]).toBe('/api/sky/iss');
    expect(reading.status).toBe('ready');
    expect(reading.fix?.timestamp).toBe(NOW / 1000);
    expect(reading.prevFix?.timestamp).toBe(NOW / 1000 - 30);
    expect(repo.latest()).toBe(reading);
  });

  it('shares one request among simultaneous callers and keeps the answer for 10 seconds', async () => {
    fetchMock.mockImplementation(() => Promise.resolve(Response.json(REPLY)));
    const repo = new IssHttpRepository();
    const [a, b] = await Promise.all([repo.read(), repo.read()]);
    expect(a).toBe(b);
    vi.setSystemTime(NOW + 9_999);
    await repo.read();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    vi.setSystemTime(NOW + 10_000);
    await repo.read();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('passes on the server switch', async () => {
    fetchMock.mockResolvedValue(Response.json({ disabled: true }));
    expect((await new IssHttpRepository().read()).status).toBe('disabled');
  });

  it.each([
    ['an answer that is not ok', () => Response.json(REPLY, { status: 500 })],
    ['a stale fix', () => Response.json({ fix: wire(NOW / 1000 - 300), prevFix: null, fetchedAt: NOW })],
    ['an unavailable server', () => Response.json({ unavailable: true })],
  ])('reads %s as unavailable', async (_name, make) => {
    fetchMock.mockResolvedValue(make());
    expect((await new IssHttpRepository().read()).status).toBe('unavailable');
  });

  it('reads a network failure as unavailable and asks again after the keeping time', async () => {
    fetchMock.mockRejectedValue(new Error('offline'));
    const repo = new IssHttpRepository();
    expect((await repo.read()).status).toBe('unavailable');
    fetchMock.mockResolvedValue(Response.json(REPLY));
    vi.setSystemTime(NOW + 10_000);
    expect((await repo.read()).status).toBe('ready');
  });
});
