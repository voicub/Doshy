import { beforeEach, describe, expect, it, vi } from 'vitest';
import { exportGlb } from '@/features/cars/domain/car-optimise.utils';
import { optimiseModelFile } from '@/features/models/domain/model-optimise.utils';
import { glb } from './model-files.fixture';

// the exporter needs a browser (canvas, FileReader); the pipeline around it is what is tested here
vi.mock('@/features/cars/domain/car-optimise.utils', async (importActual) => ({
  ...(await importActual<Record<string, unknown>>()),
  exportGlb: vi.fn(),
}));

const bufferOf = (u8: Uint8Array): ArrayBuffer => u8.slice().buffer;
/** One triangle, one draw call. */
const triangleFile = (over: Record<string, unknown> = {}) => bufferOf(glb(over));
/** `copies` nodes that all show the triangle mesh: `copies` triangles and draw calls. */
const manyTriangles = (copies: number) =>
  triangleFile({
    nodes: Array.from({ length: copies }, () => ({ mesh: 0 })),
    scenes: [{ nodes: Array.from({ length: copies }, (_, i) => i) }],
  });
const padded = (n: number) => triangleFile({ extras: { pad: 'x'.repeat(n) } });

describe('optimiseModelFile', () => {
  beforeEach(() => vi.mocked(exportGlb).mockReset());

  it('hands back the packed file with the numbers before and after, read from the files themselves', async () => {
    const packed = triangleFile();
    vi.mocked(exportGlb).mockResolvedValue(packed);
    const input = manyTriangles(5);

    const out = await optimiseModelFile(input, 'standard');

    expect(out.glb).toBe(packed);
    expect(out.before).toMatchObject({ triangles: 5, drawCalls: 5, fileBytes: input.byteLength });
    expect(out.after).toMatchObject({ triangles: 1, drawCalls: 1, fileBytes: packed.byteLength });
  });

  it('keeps the input when the result is a bigger file with nothing gained', async () => {
    const input = triangleFile();
    vi.mocked(exportGlb).mockResolvedValue(padded(200));

    const out = await optimiseModelFile(input, 'light');

    expect(out.glb).toBe(input);
    expect(out.after).toEqual(out.before);
  });

  it('never keeps a compressed input, even when the result is bigger with nothing gained: a stored model must not need the decoder', async () => {
    const compressed = triangleFile({
      extensionsUsed: ['EXT_meshopt_compression'],
      extensionsRequired: ['EXT_meshopt_compression'],
    });
    const bigger = padded(200);
    vi.mocked(exportGlb).mockResolvedValue(bigger);

    const out = await optimiseModelFile(compressed, 'light');

    expect(out.glb).toBe(bigger);
    expect(out.glb).not.toBe(compressed);
  });

  it('takes a bigger file when it draws less', async () => {
    const bigger = padded(2000);
    vi.mocked(exportGlb).mockResolvedValue(bigger);
    const input = manyTriangles(3);

    const out = await optimiseModelFile(input, 'light');

    expect(bigger.byteLength).toBeGreaterThan(input.byteLength);
    expect(out.glb).toBe(bigger);
    expect(out.after.drawCalls).toBe(1);
  });

  it('reports progress that only moves forward and ends at 1', async () => {
    vi.mocked(exportGlb).mockResolvedValue(triangleFile());
    const seen: number[] = [];

    await optimiseModelFile(manyTriangles(2), 'high', (f) => seen.push(f));

    expect(seen.at(-1)).toBe(1);
    expect(seen.every((f, i) => f >= 0 && f <= 1 && (i === 0 || f >= seen[i - 1]))).toBe(true);
  });

  it('says in plain words when the file is not a model or has nothing to draw', async () => {
    const text = new TextEncoder().encode('hello').buffer;
    const empty = triangleFile({ meshes: [{ primitives: [] }] });

    await expect(optimiseModelFile(text, 'light')).rejects.toThrow(
      'does not look like a 3D model file',
    );
    await expect(optimiseModelFile(empty, 'light')).rejects.toThrow('nothing to draw');
    expect(exportGlb).not.toHaveBeenCalled();
  });
});
