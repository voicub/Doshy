// The Doshy server's polite client for the Iconify API, which serves Material Design Icons (docs/mdi-icons.md): the drawing of a few icons per request and the icon search.
// Only an icon name or a search word in a fixed URL template leaves the machine (never anything about the home), with a User-Agent that names this app. The host is fixed,
// redirects are refused, every answer has a byte cap and a timeout and is re-checked (src/features/mdi-icons/domain/mdi.utils.ts) before it is kept or returned. Found icons are kept in memory and on disk
// (bounded), so each is fetched once; an icon Iconify does not have is remembered for a while so a wrong name cannot make a request every time.
// The fetch function and the folder come in through the settings, so the node tests run it without a network.
import { inject, injectable } from 'inversify';
import { errorMessage } from '@/core/utils/guards.utils';
import { readCapped } from '@/core/utils/read-capped.utils';
import { ttlCache } from '@/core/utils/ttl-cache.utils';
import {
  ICONIFY_HOST,
  MAX_SEARCH,
  USER_AGENT,
} from '@/features/mdi-icons/domain/mdi-icons.constants';
import { MdiError } from '@/features/mdi-icons/domain/mdi-icons.errors';
import { MDI_TYPES } from '@/features/mdi-icons/domain/mdi-icons.types';
import type {
  IMdiIconifyGateway,
  MdiIconifySettings,
} from '@/features/mdi-icons/domain/mdi-iconify.gateway.interface';
import {
  cleanMdiIcon,
  isMdiName,
  mdiFromData,
  mdiSearchNames,
  searchTerm,
  type MdiIcon,
} from '@/features/mdi-icons/domain/mdi.utils';
import { boundedCache } from '@/core/services/bounded-disk-cache.service';

const CACHE_CAP_BYTES = 8 * 1024 * 1024;
const TIMEOUT_MS = 10_000;
const MAX_ANSWER_BYTES = 512 * 1024;
const FOUND_TTL_MS = 24 * 60 * 60 * 1000;
const MISSING_TTL_MS = 60 * 60 * 1000;
const SEARCH_TTL_MS = 60 * 60 * 1000;
const MEMORY_ENTRIES = 600;
/** Iconify's search never returns fewer than this many (a smaller `limit` is raised to it), so the request asks for the most we show and the answer is cut after. */
const SEARCH_LIMIT = 96;

const OFFLINE = new MdiError(
  503,
  'The icon service cannot be reached right now. Icons you already used still work; try again later.',
);

type Remembered = { icon: MdiIcon | null; at: number };

@injectable()
export class MdiIconifyGateway implements IMdiIconifyGateway {
  private readonly doFetch: typeof fetch;
  private readonly log: (message: string) => void;
  private readonly now: () => number;
  private readonly disk;
  private readonly searches;
  private readonly memory = new Map<string, Remembered>(); // null icon = Iconify has no such icon
  private readonly decoder = new TextDecoder();

  constructor(@inject(MDI_TYPES.IconifySettings) private readonly settings: MdiIconifySettings) {
    this.doFetch = settings.fetch ?? fetch;
    this.log = settings.log ?? (() => {});
    this.now = settings.now ?? Date.now;
    this.disk = boundedCache(settings.dir, CACHE_CAP_BYTES, ['mdi'], this.log);
    this.searches = ttlCache<string[]>(SEARCH_TTL_MS, 100, settings.now);
  }

  async get(names: readonly string[]): Promise<Record<string, MdiIcon>> {
    const out: Record<string, MdiIcon> = {};
    const need: string[] = [];
    for (const name of new Set(names.filter(isMdiName))) {
      const known = this.recall(name);
      const icon = known ? known.icon : await this.fromDisk(name);
      if (icon) {
        out[name] = icon;
        if (!known) this.remember(name, icon);
      } else if (!known) need.push(name);
    }
    if (!need.length) return out;
    const data = await this.getJson(`/mdi.json?icons=${need.join(',')}`);
    for (const name of need) {
      const icon = mdiFromData(data, name);
      this.remember(name, icon);
      if (!icon) continue;
      out[name] = icon;
      await this.disk.put('mdi', `${name}.json`, new TextEncoder().encode(JSON.stringify(icon))); // never throws; a missing copy only costs one more fetch next time
    }
    return out;
  }

  async search(term: string, max: number): Promise<string[]> {
    const word = searchTerm(term);
    if (!word) return [];
    const names = await this.searches.get(word, async () =>
      mdiSearchNames(
        await this.getJson(
          `/search?query=${encodeURIComponent(word)}&prefix=mdi&limit=${SEARCH_LIMIT}`,
        ),
        MAX_SEARCH,
      ),
    );
    return names.slice(0, max);
  }

  private recall(name: string): Remembered | undefined {
    const hit = this.memory.get(name);
    if (hit && this.now() - hit.at > (hit.icon ? FOUND_TTL_MS : MISSING_TTL_MS))
      this.memory.delete(name);
    return this.memory.get(name);
  }

  private remember(name: string, icon: MdiIcon | null): void {
    if (!this.memory.has(name) && this.memory.size >= MEMORY_ENTRIES)
      this.memory.delete(this.memory.keys().next().value as string); // oldest first
    this.memory.set(name, { icon, at: this.now() });
  }

  /** One GET to Iconify's fixed host: no redirects, a timeout, a byte cap; the JSON of the answer. Failures become `MdiError`s with plain sentences. */
  private async getJson(path: string): Promise<unknown> {
    if (this.settings.allow && !this.settings.allow())
      throw new MdiError(429, 'Too many icon requests at once. Try again in a minute.');
    let res: Response;
    try {
      res = await this.doFetch(`https://${ICONIFY_HOST}${path}`, {
        headers: { 'user-agent': USER_AGENT, accept: 'application/json' },
        signal: AbortSignal.timeout(TIMEOUT_MS),
        redirect: 'error',
      });
    } catch (e) {
      this.log(`mdi icons: ${errorMessage(e)}`);
      throw OFFLINE;
    }
    if (res.status === 429)
      throw new MdiError(429, 'The icon service asked us to slow down. Try again in a few minutes.');
    if (!res.ok || !res.body) throw OFFLINE;
    const announced = Number(res.headers.get('content-length'));
    const tooBig = new MdiError(502, 'The icon service sent more than this app accepts.');
    if (announced > MAX_ANSWER_BYTES) throw tooBig;
    const bytes = await readCapped(res.body, MAX_ANSWER_BYTES, announced).catch(() => null);
    if (!bytes) throw tooBig;
    try {
      return JSON.parse(this.decoder.decode(bytes));
    } catch {
      throw new MdiError(502, 'The icon service sent something this app cannot read.');
    }
  }

  private async fromDisk(name: string): Promise<MdiIcon | null> {
    const bytes = await this.disk.get('mdi', `${name}.json`);
    if (!bytes) return null;
    try {
      return cleanMdiIcon(JSON.parse(this.decoder.decode(bytes)));
    } catch {
      return null; // a damaged file is fetched again
    }
  }
}
