import { existsSync, mkdtempSync, readdirSync, rmSync, statSync, utimesSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BackupStage } from '@/features/backup/data/backup-stage.service';
import { STAGE_TTL_MS } from '@/features/backup/domain/backup.constants';

const bodyOf = (...parts: string[]) =>
  new ReadableStream<Uint8Array>({
    start(c) {
      for (const p of parts) c.enqueue(new TextEncoder().encode(p));
      c.close();
    },
  });
const folder = () => join(process.env.TMPDIR ?? tmpdir(), 'doshy-backup-stage');

describe('BackupStage', () => {
  let root = '';
  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'doshy-stage-test-'));
    vi.stubEnv('TMPDIR', root); // the stage folder lives under the temp folder of the process
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    rmSync(root, { recursive: true, force: true });
  });

  it('streams an upload to a file and reads it back by offset', async () => {
    const stage = new BackupStage();
    const { id, size } = await stage.save(bodyOf('hello ', 'world'), 100);
    expect(id).toMatch(/^[0-9a-f]{32}$/);
    expect(size).toBe(11);
    const file = stage.open(id);
    expect(file.size).toBe(11);
    expect(Buffer.from(file.read(6, 5)).toString()).toBe('world');
    file.close();
    stage.discard(id);
    expect(() => stage.open(id)).toThrow(/no longer here/);
  });

  it('refuses a body past the cap with 413 and keeps nothing', async () => {
    const stage = new BackupStage();
    const before = existsSync(folder()) ? readdirSync(folder()).length : 0;
    await expect(stage.save(bodyOf('x'.repeat(30), 'y'.repeat(30)), 40)).rejects.toMatchObject({ status: 413 });
    expect(existsSync(folder()) ? readdirSync(folder()).length : 0).toBe(before);
  });

  it('refuses an empty body and never turns a request value into another path', async () => {
    const stage = new BackupStage();
    await expect(stage.save(bodyOf(), 100)).rejects.toMatchObject({ status: 400 });
    await expect(stage.save(null, 100)).rejects.toMatchObject({ status: 400 });
    for (const bad of ['../../etc/passwd', 'a'.repeat(32).toUpperCase(), '']) expect(() => stage.open(bad)).toThrow(/no longer here/);
    expect(() => stage.discard('../x')).not.toThrow();
  });

  it('sweeps files older than the time to live', async () => {
    const stage = new BackupStage();
    const old = await stage.save(bodyOf('old'), 100);
    const fresh = await stage.save(bodyOf('new'), 100);
    const path = join(folder(), `${old.id}.zip`);
    const past = new Date(statSync(path).mtimeMs - STAGE_TTL_MS - 5000);
    utimesSync(path, past, past);
    stage.sweep();
    expect(() => stage.open(old.id)).toThrow();
    stage.open(fresh.id).close();
    stage.discard(fresh.id);
  });
});
