import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CANVAS_WAIT_MS,
  resetWarmer,
  setWarmer,
  warmScene,
  warmTemplate,
} from '@/app/_shell/scene-warm.runtime';
import { makeTemplate } from '@test/features/models/domain/template.fixture';

describe('warming models on the canvas', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    resetWarmer();
  });
  afterEach(() => {
    resetWarmer();
    vi.useRealTimers();
  });

  it('hands the model to the canvas when it is there', async () => {
    const warm = vi.fn(async () => undefined);
    setWarmer(warm);
    const tpl = makeTemplate();

    await warmTemplate(tpl);

    expect(warm).toHaveBeenCalledWith(tpl);
  });

  it('holds a model that is parsed before the canvas exists, and warms it the moment the canvas registers', async () => {
    const warm = vi.fn(async () => undefined);
    const done = vi.fn();
    const tpl = makeTemplate();
    void warmTemplate(tpl).then(done);

    await vi.advanceTimersByTimeAsync(1_000);
    expect(warm).not.toHaveBeenCalled();
    expect(done).not.toHaveBeenCalled();

    setWarmer(warm);
    await vi.advanceTimersByTimeAsync(0);

    expect(warm).toHaveBeenCalledWith(tpl);
    expect(done).toHaveBeenCalled();
  });

  it('gives up waiting for a canvas that never comes, once for all models (no WebGL must not hold the splash)', async () => {
    const done = vi.fn();
    void warmTemplate(makeTemplate()).then(done);
    await vi.advanceTimersByTimeAsync(2_000);
    void warmTemplate(makeTemplate()).then(done); // a later model shares the first one's deadline

    await vi.advanceTimersByTimeAsync(CANVAS_WAIT_MS - 2_000);

    expect(done).toHaveBeenCalledTimes(2);
  });

  it('does not warm on a canvas that was removed', async () => {
    const warm = vi.fn(async () => undefined);
    setWarmer(warm);
    setWarmer(null);
    const done = vi.fn();
    void warmTemplate(makeTemplate()).then(done);

    await vi.advanceTimersByTimeAsync(CANVAS_WAIT_MS);

    expect(warm).not.toHaveBeenCalled();
    expect(done).toHaveBeenCalled();
  });

  it('compiles the whole scene through the canvas, and does nothing without one', async () => {
    await expect(warmScene()).resolves.toBeUndefined();
    const scene = vi.fn(async () => undefined);
    setWarmer(async () => undefined, scene);

    await warmScene();

    expect(scene).toHaveBeenCalledTimes(1);
    setWarmer(null);
    await warmScene();
    expect(scene).toHaveBeenCalledTimes(1);
  });
});
