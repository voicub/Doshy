import { describe, expect, it, vi } from 'vitest';
import { MdiHttpRepository } from '@/features/mdi-icons/data/mdi.http.repository';
import { makeMdiIcon } from '@test/features/mdi-icons/domain/mdi-icon.fixture';

const LAMP = makeMdiIcon();

type Sent = { url: string; init?: RequestInit };

/** Stubs `fetch` with the replies in order and records what was sent. */
function stubFetch(...replies: Response[]) {
  const sent: Sent[] = [];
  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    sent.push({ url, init });
    return replies.shift() ?? Response.json({});
  });
  vi.stubGlobal('fetch', fetchMock);
  return { sent, fetchMock };
}

describe('MdiHttpRepository', () => {
  const repo = new MdiHttpRepository();

  describe('guests', () => {
    it('make zero requests for icons or for a search, even for an uncached manual icon', async () => {
      const { fetchMock } = stubFetch();
      expect(await repo.fetchBatch(['lamp'], true)).toEqual({ icons: {}, off: false });
      expect(await repo.search('lamp', true)).toEqual([]);
      expect(fetchMock).not.toHaveBeenCalled();
    });
  });

  describe('fetchBatch', () => {
    it('asks for the valid names, once each, and keeps only requested clean drawings', async () => {
      const evil = { ...LAMP, body: '<image href="https://bad.test"/>' };
      const { sent } = stubFetch(Response.json({ icons: { lamp: LAMP, evil, unasked: LAMP } }));
      const got = await repo.fetchBatch(['lamp', 'evil', '../x', 'lamp'], false);
      expect(sent[0].url).toBe('/api/icons/mdi?names=lamp,evil');
      expect(got).toEqual({ icons: { lamp: LAMP }, off: false });
    });

    it('asks for at most 40 names at a time', async () => {
      const { sent } = stubFetch();
      await repo.fetchBatch(Array.from({ length: 60 }, (_, i) => `icon-${i}`), false);
      expect(new URL(sent[0].url, 'http://x').searchParams.get('names')?.split(',')).toHaveLength(40);
    });

    it('makes no request without a valid name', async () => {
      const { fetchMock } = stubFetch();
      expect(await repo.fetchBatch(['../x', 'A B'], false)).toEqual({ icons: {}, off: false });
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it('tells a server with downloads switched off (403) from a failure', async () => {
      stubFetch(new Response(null, { status: 403 }), new Response(null, { status: 503 }));
      expect(await repo.fetchBatch(['lamp'], false)).toEqual({ icons: {}, off: true });
      await expect(repo.fetchBatch(['lamp'], false)).rejects.toThrow(/downloaded/);
    });

    it('treats an answer that is not a list of icons as no icons', async () => {
      stubFetch(Response.json({ icons: 'nope' }));
      expect(await repo.fetchBatch(['lamp'], false)).toEqual({ icons: {}, off: false });
    });
  });

  describe('search', () => {
    it('normalises the query, passes the cancellation on and returns each name once', async () => {
      const controller = new AbortController();
      const { sent } = stubFetch(Response.json({ names: ['lamp', 'desk-lamp', 'lamp'] }));
      expect(await repo.search(' LAMP! ', false, controller.signal)).toEqual(['lamp', 'desk-lamp']);
      expect(sent[0].url).toBe('/api/icons/search?q=lamp&limit=48');
      expect(sent[0].init?.signal).toBe(controller.signal);
    });

    it('refuses the whole answer when one name is not an icon name', async () => {
      stubFetch(Response.json({ names: ['../x', 'lamp'] }));
      expect(await repo.search('lamp', false)).toEqual([]);
    });

    it('makes no request for text that is not a search', async () => {
      const { fetchMock } = stubFetch();
      expect(await repo.search('!', false)).toEqual([]);
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it('says in plain words that downloads are off, or that the search failed', async () => {
      stubFetch(new Response(null, { status: 403 }), new Response(null, { status: 503 }));
      await expect(repo.search('lamp', false)).rejects.toThrow(/switched off/);
      await expect(repo.search('lamp', false)).rejects.toThrow(/searched/);
    });
  });
});
