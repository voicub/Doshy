import { describe, expect, it } from 'vitest';
import { oversizedDocument } from '@/features/backup/domain/backup-build.utils';
import { MAX_DOC_BYTES } from '@/features/backup/domain/backup.constants';

describe('oversizedDocument', () => {
  it('names a JSON document an import would refuse, and ignores big stored files', () => {
    expect(oversizedDocument([{ name: 'plans.json', size: MAX_DOC_BYTES + 1 }])).toBe('plans.json');
    expect(oversizedDocument([{ name: 'plans.json', size: MAX_DOC_BYTES }])).toBeNull();
    expect(
      oversizedDocument([{ name: `resources/${'a'.repeat(64)}`, size: MAX_DOC_BYTES + 1 }]),
    ).toBeNull();
  });
});
