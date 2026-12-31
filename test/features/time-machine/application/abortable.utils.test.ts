import { describe, expect, it, vi } from 'vitest';
import { abortable } from '@/features/time-machine/application/abortable.utils';

describe('abortable', () => {
  it('is the value itself without a signal', async () => {
    const p = Promise.resolve(3);
    expect(abortable(p)).toBe(p);
  });

  it('resolves and rejects with the value when the signal stays quiet', async () => {
    const ctl = new AbortController();
    await expect(abortable(Promise.resolve(3), ctl.signal)).resolves.toBe(3);
    await expect(abortable(Promise.reject(new Error('no')), ctl.signal)).rejects.toThrow('no');
  });

  it('rejects with an AbortError when the signal aborts first, and leaves the value running', async () => {
    const ctl = new AbortController();
    const slow = Promise.withResolvers<number>();
    const waiting = abortable(slow.promise, ctl.signal);
    ctl.abort();
    await expect(waiting).rejects.toMatchObject({ name: 'AbortError' });
    slow.resolve(5);
    await expect(slow.promise).resolves.toBe(5);
  });

  it('rejects at once for a signal that is already aborted', async () => {
    const ctl = new AbortController();
    ctl.abort();
    await expect(abortable(new Promise<number>(() => undefined), ctl.signal)).rejects.toMatchObject(
      { name: 'AbortError' },
    );
  });

  it('leaves no listener on a signal that outlives the answered request', async () => {
    const ctl = new AbortController();
    const remove = vi.spyOn(ctl.signal, 'removeEventListener');
    await abortable(Promise.resolve(1), ctl.signal);
    expect(remove).toHaveBeenCalledWith('abort', expect.any(Function));
  });
});
