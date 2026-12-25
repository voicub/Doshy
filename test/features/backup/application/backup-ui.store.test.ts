import { beforeEach, describe, expect, it, vi } from 'vitest';
import { BACKUP_PARTS } from '@/features/backup/domain/backup.model';
import type { IBackupClient } from '@/features/backup/domain/backup.http.repository.interface';
import { BACKUP_TYPES } from '@/features/backup/domain/backup.types';
import { bindFake } from '@test/core/di/container.fake';
import { FakeBackupClient } from '@test/features/backup/domain/backup.client.fake';
import { useBackupUi } from '@/features/backup/application/backup-ui.store';
import { makePreview } from '@test/features/backup/domain/backup.fixture';

vi.mock(
  '@/core/di/container',
  async () => (await import('@test/core/di/container.fake')).containerModule,
);

const zip = () => new File([new Uint8Array([80, 75])], 'backup.zip');
// the discard runs in a promise chain: let it settle without a wall clock wait
const flush = async () => {
  for (let i = 0; i < 5; i++) await Promise.resolve();
};

describe('useBackupUi', () => {
  let client: FakeBackupClient;
  const store = useBackupUi;
  beforeEach(() => {
    client = bindFake<IBackupClient>(
      BACKUP_TYPES.Client,
      new FakeBackupClient(),
    ) as FakeBackupClient;
    store.setState(store.getInitialState(), true);
  });

  it('opens on a tab and closes', () => {
    store.getState().show('import');
    expect(store.getState()).toMatchObject({ open: true, tab: 'import' });

    store.getState().close();
    expect(store.getState().open).toBe(false);
  });

  it('starts with every part checked and toggles one off and on in the order of the parts', () => {
    expect(store.getState().parts).toEqual(BACKUP_PARTS);

    store.getState().togglePart('models');
    expect(store.getState().parts).toEqual(BACKUP_PARTS.filter((p) => p !== 'models'));

    store.getState().togglePart('models');
    expect(store.getState().parts).toEqual(BACKUP_PARTS);
  });

  it('loads the estimate, and keeps the reason when it fails', async () => {
    await store.getState().loadEstimate();
    expect(store.getState().estimate).toEqual(client.estimateAnswer);

    client.failNext('estimate', new Error('Wait a minute.'));
    await store.getState().loadEstimate();
    expect(store.getState()).toMatchObject({ estimating: false, estimateError: 'Wait a minute.' });
  });

  it('gives the export address of the chosen parts', () => {
    expect(store.getState().exportHref(['plans'])).toBe('/api/backup/export?include=plans');
  });

  it('goes from a chosen file to a preview, then applies it in the chosen mode', async () => {
    const release = client.holdNext('preview');
    const choosing = store.getState().choose(zip());
    expect(store.getState().step).toBe('uploading');
    release();
    await choosing;
    expect(store.getState()).toMatchObject({ step: 'preview', mode: 'add' });
    expect(store.getState().preview).toEqual(client.previewAnswer);

    store.getState().setMode('replace');
    await store.getState().apply();

    expect(store.getState().step).toBe('done');
    expect(store.getState().result?.mode).toBe('replace');
    expect(client.callsTo('apply')[0]?.args).toEqual([client.previewAnswer.stageId, 'replace']);
  });

  it('refuses to apply a bundle with blockers', async () => {
    client.previewAnswer = makePreview({ blockers: ['Not enough room.'] });
    await store.getState().choose(zip());

    await store.getState().apply();

    expect(client.callsTo('apply')).toHaveLength(0);
    expect(store.getState().step).toBe('preview');
  });

  it('shows the reason when the file cannot be used', async () => {
    client.failNext('preview', new Error('Not a Doshy backup.'));

    await store.getState().choose(zip());

    expect(store.getState()).toMatchObject({
      step: 'error',
      error: 'Not a Doshy backup.',
      preview: null,
    });
  });

  it('keeps the preview when apply fails so it can be tried again', async () => {
    await store.getState().choose(zip());
    client.failNext('apply', new Error('Disk full.'));

    await store.getState().apply();
    expect(store.getState()).toMatchObject({ step: 'error', error: 'Disk full.' });
    expect(store.getState().preview).not.toBeNull();

    await store.getState().apply();
    expect(store.getState().step).toBe('done');
  });

  it('discards a staged bundle on close and on cancel, but not after it was applied', async () => {
    await store.getState().choose(zip());
    store.getState().close();
    await flush();
    expect(client.callsTo('discard')).toHaveLength(1);
    expect(store.getState()).toMatchObject({ open: false, step: 'idle', preview: null });

    await store.getState().choose(zip());
    store.getState().reset();
    await flush();
    expect(client.callsTo('discard')).toHaveLength(2);

    await store.getState().choose(zip());
    await store.getState().apply();
    store.getState().close();
    await flush();
    expect(client.callsTo('discard')).toHaveLength(2);
  });

  it('discards an upload that finishes after the dialog was closed', async () => {
    const release = client.holdNext('preview');
    const choosing = store.getState().choose(zip());
    store.getState().close();
    release();
    await choosing;
    await flush();

    expect(store.getState().step).toBe('idle');
    expect(client.callsTo('discard')[0]?.args).toEqual([client.previewAnswer.stageId]);
  });

  it('ignores a failure of the discard', async () => {
    await store.getState().choose(zip());
    client.failNext('discard');

    store.getState().close();
    await flush();

    expect(store.getState().open).toBe(false);
  });
});
