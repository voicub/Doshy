import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  hiddenFraction,
  MAX_INTERIOR_TRIANGLES,
  splitInterior,
  type Soup,
} from '@/features/models/domain/model-interior.utils';

const FACES = [
  [0, 2, 1],
  [0, 3, 2],
  [4, 5, 6],
  [4, 6, 7],
  [0, 1, 5],
  [0, 5, 4],
  [2, 3, 7],
  [2, 7, 6],
  [1, 2, 6],
  [1, 6, 5],
  [3, 0, 4],
  [3, 4, 7],
];

/** Closed boxes as one soup: `[min, max]` corners, 8 vertices and 12 triangles each. */
function boxes(...list: [[number, number, number], [number, number, number]][]): Soup {
  const positions: number[] = [];
  const index: number[] = [];
  list.forEach(([a, b], n) => {
    for (const z of [a[2], b[2]])
      for (const [x, y] of [
        [a[0], a[1]],
        [b[0], a[1]],
        [b[0], b[1]],
        [a[0], b[1]],
      ])
        positions.push(x, y, z);
    for (const f of FACES) index.push(...f.map((v) => v + n * 8));
  });
  return { positions: Float32Array.from(positions), index: Uint32Array.from(index) };
}

const hollow = (): Soup => {
  const a = boxes(
    [
      [-1, -1, -1],
      [1, 1, 1],
    ],
    [
      [-0.5, -0.5, -0.5],
      [0.5, 0.5, 0.5],
    ],
  );
  return a;
};

afterEach(() => vi.restoreAllMocks());

describe('splitInterior', () => {
  it('splits the triangles of a box inside a box from the outer one', async () => {
    // a closed box has no hole: the outer faces fully hide the inner box (the outer box is solid on every side)
    const { kept, removed } = await splitInterior(hollow(), { tick: () => Promise.resolve() });

    expect(Array.from(kept)).toEqual(Array.from({ length: 12 }, (_, i) => i));
    expect(Array.from(removed)).toEqual(Array.from({ length: 12 }, (_, i) => i + 12));
  });

  it('keeps everything when two boxes stand side by side', async () => {
    const soup = boxes(
      [
        [0, 0, 0],
        [1, 1, 1],
      ],
      [
        [2, 0, 0],
        [3, 1, 1],
      ],
    );

    const { removed } = await splitInterior(soup);

    expect(removed).toHaveLength(0);
  });

  it('lets a triangle of see-through material hide nothing', async () => {
    const soup = hollow();
    soup.clear = new Uint8Array(24).fill(1, 0, 12); // the outer box is glass

    const { removed } = await splitInterior(soup);

    expect(removed).toHaveLength(0);
  });

  it('keeps a model with no triangles, and one that is too big to check', async () => {
    const empty = { positions: new Float32Array(0), index: new Uint32Array(0) };
    const big = {
      positions: new Float32Array(9),
      index: new Uint32Array((MAX_INTERIOR_TRIANGLES + 1) * 3),
    };

    expect((await splitInterior(empty)).removed).toHaveLength(0);
    const out = await splitInterior(big);
    expect(out.removed).toHaveLength(0);
    expect(out.kept).toHaveLength(MAX_INTERIOR_TRIANGLES + 1);
  });

  it('hands control back to the page while it works, so a long check does not freeze it', async () => {
    let now = 0;
    vi.spyOn(performance, 'now').mockImplementation(() => (now += 20));
    const tick = vi.fn(() => Promise.resolve());

    await splitInterior(hollow(), { tick });

    expect(tick.mock.calls.length).toBeGreaterThan(1);
  });
});

describe('hiddenFraction', () => {
  it('is the share of triangles that can go', async () => {
    expect(await hiddenFraction(hollow())).toBeCloseTo(0.5);
    expect(
      await hiddenFraction({ positions: new Float32Array(0), index: new Uint32Array(0) }),
    ).toBe(0);
  });
});
