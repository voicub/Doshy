import type { IngressErrorCode, IngressLookup } from './supervisor.service.interface';

/**
 * What the Supervisor writes for `ingress_entry` (`/api/hassio_ingress/<token>`) and `ingress_url` (`/api/hassio_ingress/<token>/` followed by the add-on's own
 * `ingress_entry` setting: with `ingress_entry: /` it is `.../<token>//`, which is what Doshy's config has). Only the token is taken from either; the token is URL safe.
 */
const INGRESS_PATH = /^\/api\/hassio_ingress\/([A-Za-z0-9_-]{1,128})(?:\/[^\s?#]*)?$/;
/** The Supervisor's own slug rule (`RE_SLUG`) allows a dot as well. */
const SLUG = /^[A-Za-z0-9_.-]{1,64}$/;

/** A failed look is not repeated sooner than this, so a Supervisor that is not ready yet is not asked on every `/api/index`, and is asked again soon. */
export const INGRESS_RETRY_MS = 5_000;

const NOT_ADDON: IngressLookup = { ingress: null, error: 'not_addon' };
const fail = (error: IngressErrorCode): IngressLookup => ({ ingress: null, error });

/** The reason a look at the Supervisor failed, thrown by the code that makes the request. */
export class SupervisorLookupError extends Error {
  constructor(readonly code: IngressErrorCode) {
    super(code);
  }
}

/** `data` of the Supervisor's `GET /addons/self/info` (body `{ result: "ok", data }`) as an ingress address, or the reason there is none. */
export function readSelfInfo(body: unknown): IngressLookup {
  const data = (body as { data?: Record<string, unknown> } | null)?.data;
  if (typeof data !== 'object' || data === null) return fail('supervisor_bad_body');
  if (typeof data.slug !== 'string' || !SLUG.test(data.slug)) return fail('supervisor_bad_body');
  const given = [data.ingress_entry, data.ingress_url].filter(
    (v): v is string => typeof v === 'string' && v !== '',
  );
  if (given.length === 0) return fail('no_ingress');
  for (const text of given) {
    const match = INGRESS_PATH.exec(text);
    if (match)
      return { ingress: { path: `/api/hassio_ingress/${match[1]}`, slug: data.slug }, error: null };
  }
  return fail('bad_ingress_url');
}

/** `index` with the ingress fields added when there is an address, else with `ingressError` (the reason), so the integration can say why it has none. */
export function withIngress<T extends object>(
  index: T,
  lookup: IngressLookup,
): T & { ingress?: string; addonSlug?: string; ingressError?: IngressErrorCode } {
  return lookup.ingress
    ? { ...index, ingress: lookup.ingress.path, addonSlug: lookup.ingress.slug }
    : { ...index, ingressError: lookup.error };
}

type LookupDeps = {
  /** The add-on token; without it Doshy is not an add-on and nothing is asked. */
  token: string | undefined;
  /** The parsed JSON of `GET /addons/self/info`; rejects (with a `SupervisorLookupError` when it knows why) when the Supervisor cannot be reached or refuses. */
  load: () => Promise<unknown>;
  now: () => number;
};

/**
 * The address of this add-on, asked once (concurrent callers share the one request) and kept after the first success. A failure answers the same reason at once
 * for `INGRESS_RETRY_MS`, then the next caller asks again. It never rejects.
 */
export function createIngressLookup(deps: LookupDeps): () => Promise<IngressLookup> {
  let found: IngressLookup | null = null;
  let failed: IngressLookup | null = null;
  let retryAt = 0;
  let inflight: Promise<IngressLookup> | null = null;
  const look = async (): Promise<IngressLookup> => {
    let result: IngressLookup;
    try {
      result = readSelfInfo(await deps.load());
    } catch (error) {
      result = fail(error instanceof SupervisorLookupError ? error.code : 'supervisor_unreachable');
    }
    if (result.ingress) found = result;
    else {
      failed = result;
      retryAt = deps.now() + INGRESS_RETRY_MS;
    }
    return result;
  };
  return () => {
    if (!deps.token) return Promise.resolve(NOT_ADDON);
    if (found) return Promise.resolve(found);
    if (failed && deps.now() < retryAt) return Promise.resolve(failed);
    inflight ??= look().finally(() => {
      inflight = null;
    });
    return inflight;
  };
}
