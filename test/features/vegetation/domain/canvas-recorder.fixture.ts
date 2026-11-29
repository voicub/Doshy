import { createHash } from 'node:crypto';
import { setTilePx } from '@/features/vegetation/domain/foliage-atlas-kit.utils';

/** The tile size atlas painters are recorded at: small, painters only ever see 0..128 units. */
export const RECORD_TILE_PX = 64;

/**
 * A canvas 2D context that draws nothing and writes every call and every property it is given to `log`, numbers to six decimals.
 * Whatever it returns (a gradient, a path) records the same way, so a painter runs unchanged.
 */
export function recordingContext(log: string[]): CanvasRenderingContext2D {
  const show = (value: unknown): string =>
    typeof value === 'number'
      ? value.toFixed(6)
      : typeof value === 'string' || typeof value === 'boolean'
        ? String(value)
        : 'object';
  const node = (path: string): unknown =>
    new Proxy(function () {}, {
      get: (_target, key) => (typeof key === 'symbol' ? undefined : node(`${path}.${key}`)),
      set: (_target, key, value) => {
        log.push(`${path}.${String(key)}=${show(value)}`);
        return true;
      },
      apply: (_target, _this, args: unknown[]) => {
        log.push(`${path}(${args.map(show).join(',')})`);
        return node(`${path}()`);
      },
    });
  return node('g') as CanvasRenderingContext2D;
}

/** The digest of everything `paint` draws, and how many calls that was. */
export function paintDigest(paint: (g: CanvasRenderingContext2D) => void): {
  digest: string;
  calls: number;
} {
  setTilePx(RECORD_TILE_PX);
  const log: string[] = [];
  paint(recordingContext(log));
  return { digest: createHash('sha1').update(log.join('\n')).digest('hex'), calls: log.length };
}
