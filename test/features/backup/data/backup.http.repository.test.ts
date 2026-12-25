import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, NetError } from '@/core/services/db/db-http.utils';
import { BackupHttpRepository } from '@/features/backup/data/backup.http.repository';
import { makeEstimate, makePreview, makeResult } from '@test/features/backup/domain/backup.fixture';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

describe('BackupHttpRepository', () => {
  const repo = new BackupHttpRepository();
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });
  afterEach(() => vi.unstubAllGlobals());

  const lastCall = () => {
    const [url, init] = fetchMock.mock.calls.at(-1) ?? [];
    return { url: String(url), init: init ?? {} };
  };

  it('reads the estimate', async () => {
    const estimate = makeEstimate();
    fetchMock.mockResolvedValue(json({ estimate }));

    expect(await repo.estimate()).toEqual(estimate);
    expect(lastCall().url).toBe('/api/backup/estimate');
  });

  it('makes the export address from the chosen parts', () => {
    expect(repo.exportUrl(['plans', 'models'])).toBe('/api/backup/export?include=plans,models');
  });

  it('prefixes the export address with the ingress base', () => {
    vi.stubGlobal('window', { __DOSHY_BASE__: '/api/hassio_ingress/tok' });

    expect(repo.exportUrl(['pieces'])).toBe(
      '/api/hassio_ingress/tok/api/backup/export?include=pieces',
    );
  });

  it('posts the file itself as a zip body', async () => {
    const preview = makePreview();
    fetchMock.mockResolvedValue(json({ preview }));
    const file = new File([new Uint8Array([80, 75, 3, 4])], 'doshy-backup.zip');

    expect(await repo.preview(file)).toEqual(preview);

    const { url, init } = lastCall();
    expect(url).toBe('/api/backup/import?step=preview');
    expect(init.method).toBe('POST');
    expect(init.body).toBe(file);
    expect(new Headers(init.headers).get('content-type')).toBe('application/zip');
  });

  it('applies a staged bundle in a mode', async () => {
    const result = makeResult({ mode: 'replace' });
    fetchMock.mockResolvedValue(json({ result }));

    expect(await repo.apply('s1', 'replace')).toEqual(result);

    const { url, init } = lastCall();
    expect(url).toBe('/api/backup/import?step=apply');
    expect(init.method).toBe('POST');
    expect(JSON.parse(String(init.body))).toEqual({ stageId: 's1', mode: 'replace' });
  });

  it('discards a staged bundle', async () => {
    fetchMock.mockResolvedValue(json({ ok: true }));

    await repo.discard('s1');

    const { url, init } = lastCall();
    expect(url).toBe('/api/backup/import?step=discard');
    expect(JSON.parse(String(init.body))).toEqual({ stageId: 's1' });
  });

  it('turns a refusal into an ApiError with the server message', async () => {
    fetchMock.mockResolvedValue(json({ error: 'Not a Doshy backup.', code: 'bad-bundle' }, 400));

    await expect(repo.preview(new File([], 'x.zip'))).rejects.toMatchObject({
      message: 'Not a Doshy backup.',
      status: 400,
      code: 'bad-bundle',
    });
    await expect(repo.preview(new File([], 'x.zip'))).rejects.toBeInstanceOf(ApiError);
  });

  it('turns a rate limit and a server failure into a NetError', async () => {
    fetchMock.mockResolvedValueOnce(json({ error: 'Wait a minute.', code: 'rate' }, 429));
    fetchMock.mockResolvedValueOnce(json({ error: 'Broken.', code: 'x' }, 500));

    await expect(repo.estimate()).rejects.toBeInstanceOf(NetError);
    await expect(repo.estimate()).rejects.toBeInstanceOf(NetError);
  });
});
