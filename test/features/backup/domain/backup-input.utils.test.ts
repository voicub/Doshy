import { describe, expect, it } from 'vitest';
import {
  backupFileName,
  parseApplyBody,
  parseDiscardBody,
  parseInclude,
} from '@/features/backup/domain/backup-input.utils';

describe('request input', () => {
  it('parses include in the canonical order and refuses empty and unknown parts', () => {
    expect(parseInclude('mobile,plans')).toEqual(['plans', 'mobile']);
    expect(() => parseInclude('')).toThrow(/Choose/);
    expect(() => parseInclude(null)).toThrow(/Choose/);
    expect(() => parseInclude('plans,secrets')).toThrow(/secrets/);
  });

  it('checks the stage id before it can become a path', () => {
    const id = 'a'.repeat(32);
    expect(parseApplyBody({ stageId: id, mode: 'replace' })).toEqual({
      stageId: id,
      mode: 'replace',
    });
    expect(() => parseApplyBody({ stageId: '../../etc/passwd', mode: 'add' })).toThrow();
    expect(() => parseApplyBody({ stageId: id, mode: 'wipe' })).toThrow(/add or replace/);
    expect(() => parseDiscardBody({ stageId: 'x' })).toThrow();
  });

  it('names the file doshy-backup-YYYYMMDD-HHMM.zip', () => {
    expect(backupFileName(new Date(2026, 0, 5, 9, 7))).toBe('doshy-backup-20260105-0907.zip');
  });
});
