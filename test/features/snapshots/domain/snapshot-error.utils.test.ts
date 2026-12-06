import { describe, expect, it } from 'vitest';
import { SnapshotError, snapshotMessage } from '@/features/snapshots/domain/snapshot-error.utils';

describe('snapshotMessage', () => {
  it('shows the sentence of a snapshot error', () => {
    expect(snapshotMessage(new SnapshotError('This tab is in the background.'), 'x')).toBe(
      'This tab is in the background.',
    );
  });

  it('never shows the text of a browser error', () => {
    expect(
      snapshotMessage(
        new DOMException("Failed to execute 'toBlob'"),
        'The picture could not be made.',
      ),
    ).toBe('The picture could not be made.');
  });
});
