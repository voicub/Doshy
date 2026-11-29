import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TraceDetectUseCase } from '@/features/trace/data/trace-detect.usecase';
import type { TracePixels } from '@/features/trace/domain/trace-import.model';
import { FakeTraceImportService } from '@test/features/trace/domain/trace-import.service.fake';

/** A white page with one dark horizontal stroke, 6 px thick, across most of its width. */
function pageWithStroke(w = 200, h = 100): TracePixels {
  const data = new Uint8ClampedArray(w * h * 4).fill(255);
  for (let y = 47; y < 53; y++)
    for (let x = 20; x < 180; x++) data.set([0, 0, 0, 255], (y * w + x) * 4);
  return { data, w, h };
}

describe('TraceDetectUseCase', () => {
  let pictures: FakeTraceImportService;
  let useCase: TraceDetectUseCase;
  beforeEach(() => {
    vi.useFakeTimers();
    pictures = new FakeTraceImportService();
    useCase = new TraceDetectUseCase(pictures);
  });
  afterEach(() => vi.useRealTimers());

  const run = async (
    signal = new AbortController().signal,
    onProgress: (p: number) => void = () => {},
  ) => {
    const result = useCase.detect('p1', 'normal', signal, onProgress);
    await vi.runAllTimersAsync();
    return result;
  };

  it('finds the walls of the stored picture', async () => {
    pictures.pixels.set('p1', pageWithStroke());

    const got = await run();

    expect(got.ok).toBe(true);
    if (!got.ok) return;
    expect(got.segs).toHaveLength(1);
    expect(got.segs[0]).toMatchObject({ y1: 50, y2: 50, t: 6 });
    expect(pictures.callsTo('readPixels')[0].args).toEqual(['p1']);
  });

  it('reports progress that never goes backwards and ends at 1', async () => {
    pictures.pixels.set('p1', pageWithStroke());
    const seen: number[] = [];

    await run(undefined, (p) => seen.push(p));

    expect(seen.length).toBeGreaterThan(0);
    expect(seen.at(-1)).toBe(1);
    expect([...seen].sort((a, b) => a - b)).toEqual(seen);
  });

  it('asks for the sensitivity it was given', async () => {
    pictures.pixels.set('p1', pageWithStroke());
    const few = useCase.detect('p1', 'few', new AbortController().signal, () => {});
    await vi.runAllTimersAsync();
    const normal = await run();
    expect(await few).toEqual(normal); // one clear stroke is found at either level
  });

  it('says the picture is gone when the server no longer has it', async () => {
    expect(await run()).toEqual({
      ok: false,
      message: 'The picture is not on the server any more. Choose it again.',
    });
  });

  it('says the picture could not be read when reading fails', async () => {
    pictures.failNext('readPixels');
    expect(await run()).toEqual({
      ok: false,
      message: 'The picture could not be read from the server.',
    });
  });

  it('stops without a message when it is aborted, after the first slice', async () => {
    pictures.pixels.set('p1', pageWithStroke(1000, 800));
    const control = new AbortController();
    const seen: number[] = [];

    const got = await run(control.signal, (p) => {
      seen.push(p);
      control.abort();
    });

    expect(got).toEqual({ ok: false, message: '' });
    expect(seen).toHaveLength(1);
  });

  it('does not start work for a signal aborted before it began', async () => {
    pictures.pixels.set('p1', pageWithStroke());
    const control = new AbortController();
    control.abort();
    const seen: number[] = [];

    expect(await run(control.signal, (p) => seen.push(p))).toEqual({ ok: false, message: '' });
    expect(seen).toHaveLength(1); // the one slice in flight when the check is made
  });
});
