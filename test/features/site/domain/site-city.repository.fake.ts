import { FakeBase } from '@test/support/fake-base';
import { CITY_TTL_MS } from '@/features/site/domain/site-city.model';
import type { ISiteCityCache } from '@/features/site/domain/site-city.repository.interface';

type Stored = { bytes: Uint8Array; at: number };

/** The city disk cache in memory: files expire after 30 days and only gzip bytes are served, like the real folder. */
export class FakeSiteCityCache extends FakeBase<keyof ISiteCityCache> implements ISiteCityCache {
  private files = new Map<string, Stored>();

  /** Puts a file in as if it had been stored at `at` (epoch ms, default now). */
  seed(key: string, bytes: Uint8Array, at = Date.now()): this {
    this.files = new Map(this.files).set(key, { bytes, at });
    return this;
  }

  keys(): string[] {
    return [...this.files.keys()];
  }

  async read(key: string, now: number): Promise<Uint8Array | undefined> {
    await this.enter('read', [key, now]);
    const hit = this.files.get(key);
    if (!hit || now - hit.at >= CITY_TTL_MS) return undefined;
    return hit.bytes[0] === 0x1f && hit.bytes[1] === 0x8b ? hit.bytes : undefined;
  }

  async write(key: string, bytes: Uint8Array): Promise<void> {
    await this.enter('write', [key, bytes]);
    this.seed(key, bytes);
  }
}
