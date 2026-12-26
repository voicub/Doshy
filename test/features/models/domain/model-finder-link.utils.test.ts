import { describe, expect, it } from 'vitest';
import {
  EMPTY_LINK_CREDIT,
  isLibraryPage,
  linkProblem,
} from '@/features/models/domain/model-finder-link.utils';

const ok = { ...EMPTY_LINK_CREDIT, name: 'Chair', author: 'Ann', confirmed: true };

describe('linkProblem', () => {
  it('accepts a direct file with a full credit', () => {
    expect(linkProblem('https://x.test/chair.glb', ok)).toBeNull();
  });

  it('asks for the box, the credit and the licence words', () => {
    expect(linkProblem('', ok)).toMatch(/Paste/);
    expect(linkProblem('https://x.test/chair.glb', { ...ok, confirmed: false })).toMatch(/Tick/);
    expect(linkProblem('https://x.test/chair.glb', { ...ok, author: '' })).toMatch(/who made it/);
    expect(linkProblem('https://x.test/chair.glb', { ...ok, license: 'other' })).toMatch(/licence/);
    expect(
      linkProblem('https://x.test/chair.glb', {
        ...ok,
        license: 'other',
        licenseLabel: 'My own work',
      }),
    ).toBeNull();
  });

  it('refuses a link that is neither a file nor a library page', () => {
    expect(linkProblem('https://x.test/page', ok)).toMatch(/\.glb/);
  });

  it('needs no credit fields for a library page, only the box', () => {
    const page = 'https://polyhaven.com/a/wooden_stool';
    expect(isLibraryPage(page)).toBe(true);
    expect(linkProblem(page, { ...EMPTY_LINK_CREDIT, confirmed: true })).toBeNull();
    expect(linkProblem(page, EMPTY_LINK_CREDIT)).toMatch(/Tick/);
  });
});
