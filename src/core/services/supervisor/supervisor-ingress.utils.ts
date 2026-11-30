import type { AddonIngress } from './supervisor.service.interface';

/** What the Supervisor writes for `ingress_url` (`/api/hassio_ingress/<token>/`), without the slash at the end. The token is URL safe. */
const INGRESS_URL = /^\/api\/hassio_ingress\/([A-Za-z0-9_-]{1,128})\/?$/;
const SLUG = /^[A-Za-z0-9_-]{1,64}$/;

/** A failed look is not repeated sooner than this, so a Supervisor that is not ready yet is not asked on every `/api/index`. */
export const INGRESS_RETRY_MS = 30_000;

/** `data` of the Supervisor's `GET /addons/self/info` (body `{ result: "ok", data }`) as an ingress address; null when it is missing or has an unexpected shape. */
export function parseSelfInfo(body: unknown): AddonIngress | null {
  const data = (body as { data?: { slug?: unknown; ingress_url?: unknown } } | null)?.data;
  if (typeof data?.ingress_url !== 'string' || typeof data.slug !== 'string') return null;
  const match = INGRESS_URL.exec(data.ingress_url);
  if (!match || !SLUG.test(data.slug)) return null;
  return { path: `/api/hassio_ingress/${match[1]}`, slug: data.slug };
}

/** `index` with the ingress fields added when there is an address; unchanged (same object) when there is none. */
export function withIngress<T extends object>(
  index: T,
  ingress: AddonIngress | null,
): T & { ingress?: string; addonSlug?: string } {
  return ingress ? { ...index, ingress: ingress.path, addonSlug: ingress.slug } : index;
}

type LookupDeps = {
  /** The add-on token; without it Doshy is not an add-on and nothing is asked. */
  token: string | undefined;
  /** The parsed JSON of `GET /addons/self/info`; rejects when the Supervisor cannot be reached or refuses. */
  load: () => Promise<unknown>;
  now: () => number;
};

/**
 * The address of this add-on, asked once (concurrent callers share the one request) and kept after the first success. A failure answers null at once for
 * `INGRESS_RETRY_MS`, then the next caller asks again. It never rejects.
 */
export function createIngressLookup(deps: LookupDeps): () => Promise<AddonIngress | null> {
  let found: AddonIngress | null = null;
  let retryAt = 0;
  let inflight: Promise<AddonIngress | null> | null = null;
  const look = async (): Promise<AddonIngress | null> => {
    try {
      found = parseSelfInfo(await deps.load());
    } catch {
      found = null;
    }
    if (!found) retryAt = deps.now() + INGRESS_RETRY_MS;
    return found;
  };
  return () => {
    if (!deps.token) return Promise.resolve(null);
    if (found) return Promise.resolve(found);
    if (deps.now() < retryAt) return Promise.resolve(null);
    inflight ??= look().finally(() => {
      inflight = null;
    });
    return inflight;
  };
}
