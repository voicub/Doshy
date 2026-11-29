import { afterEach, describe, expect, it, vi } from 'vitest';
import { copyText } from '@/core/utils/clipboard.utils';

/** A page with a textarea that records what happened to it, and `execCommand` answering `copied`. */
function oldSchoolPage(copied: boolean) {
  const box = {
    value: '',
    style: { cssText: '' },
    attrs: [] as string[],
    selected: false,
    removed: false,
    setAttribute(name: string) {
      box.attrs.push(name);
    },
    select() {
      box.selected = true;
    },
    remove() {
      box.removed = true;
    },
  };
  const appended: unknown[] = [];
  const execCommand = vi.fn(() => copied);
  vi.stubGlobal('document', {
    createElement: () => box,
    body: { append: (node: unknown) => void appended.push(node) },
    execCommand,
  });
  return { box, appended, execCommand };
}

describe('copyText', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('uses the clipboard API when the page has it', async () => {
    const writeText = vi.fn(async () => undefined);
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    expect(await copyText('hello')).toBe(true);
    expect(writeText).toHaveBeenCalledWith('hello');
  });

  it('falls back to a selected textarea and execCommand on plain http', async () => {
    vi.stubGlobal('navigator', {}); // no navigator.clipboard
    const { box, appended, execCommand } = oldSchoolPage(true);
    expect(await copyText('link')).toBe(true);
    expect(box.value).toBe('link');
    expect(box.attrs).toContain('readonly');
    expect(appended).toEqual([box]);
    expect(box.selected).toBe(true);
    expect(execCommand).toHaveBeenCalledWith('copy');
  });

  it('falls back when the clipboard API refuses', async () => {
    vi.stubGlobal('navigator', {
      clipboard: { writeText: vi.fn(async () => Promise.reject(new Error('denied'))) },
    });
    const { execCommand } = oldSchoolPage(true);
    expect(await copyText('x')).toBe(true);
    expect(execCommand).toHaveBeenCalledOnce();
  });

  it('removes the textarea again, also when the copy fails', async () => {
    vi.stubGlobal('navigator', {});
    const { box } = oldSchoolPage(false);
    expect(await copyText('x')).toBe(false);
    expect(box.removed).toBe(true);
  });
});
