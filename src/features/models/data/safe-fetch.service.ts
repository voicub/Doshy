import { inject, injectable } from 'inversify';
import { fail } from '@/features/models/domain/model-library.errors';
import type { ErrorCode, Failure } from '@/features/models/domain/model-library.model';
import type { IModelSourceEnv } from '@/features/models/domain/model-source-env.service.interface';
import { MODELS_TYPES } from '@/features/models/domain/models.types';
import { hostAllowed, isPublicAddress, parseSafeUrl } from '@/features/models/domain/safe-url.utils';
import type {
  ISafeFetch,
  SafeGetOptions,
  SafeGetReply,
} from '@/features/models/domain/safe-fetch.service.interface';
import { dnsLookup, httpsRequest } from './safe-fetch-transport.adapter';

/** One request on the wire, already checked: connect to `address` (and nothing else) for `url`. */
export type RawRequest = {
  url: URL;
  address: string;
  headers: Record<string, string>;
  signal: AbortSignal;
};
export type RawReply = {
  status: number;
  headers: Record<string, string | undefined>;
  body: AsyncIterable<Uint8Array>;
};
export type SafeFetchDeps = {
  /** Every address the name resolves to. */
  lookup: (host: string) => Promise<string[]>;
  request: (req: RawRequest) => Promise<RawReply>;
  userAgent: string;
};

const REDIRECTS = [301, 302, 303, 307, 308];
/** Headers the caller never sets (the guard sets its own); everything else is forwarded to the first host only. */
const NEVER_FORWARD = ['host', 'cookie', 'user-agent', 'accept-encoding', 'content-length', 'connection'];

/** What the work of one `get` waits on: the abort signal, and a promise that rejects when it aborts (timeout or the caller's signal). */
type Guard = { signal: AbortSignal; race: <T>(p: Promise<T>) => Promise<T> };

/** Reads the body up to `maxBytes`; null when it goes past. */
async function readCapped(body: AsyncIterable<Uint8Array>, maxBytes: number, guard: Guard) {
  const it = body[Symbol.asyncIterator]();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    for (;;) {
      const step = await guard.race(it.next());
      if (step.done) break;
      total += step.value.length;
      if (total > maxBytes) return null;
      chunks.push(step.value);
    }
  } finally {
    void it.return?.()?.catch(() => undefined);
  }
  const bytes = new Uint8Array(total);
  let at = 0;
  for (const c of chunks) {
    bytes.set(c, at);
    at += c.length;
  }
  return bytes;
}

/** The address to connect to for `url`, or the Failure. Every address the name resolves to must be public, the first one is pinned. */
async function pin(url: URL, lookup: SafeFetchDeps['lookup'], code: ErrorCode, guard: Guard): Promise<string | Failure> {
  const literal = url.hostname.startsWith('[') ? url.hostname.slice(1, -1) : /^[\d.]+$/.test(url.hostname) ? url.hostname : '';
  const notFound = () => fail('offline', 'That address could not be found on the internet.');
  let addresses: string[];
  try {
    addresses = literal ? [literal] : await guard.race(lookup(url.hostname));
  } catch (e) {
    if (guard.signal.aborted) throw e;
    return notFound();
  }
  if (addresses.length === 0) return notFound();
  if (!addresses.every(isPublicAddress)) return fail(code, 'That address points to a private place, so it cannot be used.');
  return addresses[0];
}

/** Where a redirect goes, as a safe URL, or null. */
function redirectTarget(location: string | undefined, from: URL): URL | null {
  try {
    return location ? parseSafeUrl(new URL(location, from).href) : null;
  } catch {
    return null;
  }
}

function statusFailure(status: number): Failure {
  if (status === 401 || status === 403) return fail('not_allowed', 'The library did not allow this download.');
  if (status === 404) return fail('no_match', 'That file is not there.');
  if (status === 429) return fail('rate_limited', 'The library is busy right now. Try again in a minute.');
  return fail('upstream', 'The library gave an answer that could not be used.');
}

/** The reply's content type (lower case, no parameters) is one of `types`. */
const typeAllowed = (contentType: string, types: readonly string[]) => types.some((t) => contentType.startsWith(t.toLowerCase()));

/**
 * The guarded download, on injected transport so the rules are testable without a network. Redirects are followed here, never by the transport:
 * every hop goes through `parseSafeUrl`, the host list and the address check again.
 */
export function createSafeFetch(deps: SafeFetchDeps): ISafeFetch {
  async function run(start: string, o: SafeGetOptions, guard: Guard): Promise<SafeGetReply | Failure> {
    const maxRedirects = o.maxRedirects ?? (o.hosts ? 0 : 3);
    let url = parseSafeUrl(start);
    if (!url) return fail('bad_request', 'That is not a usable https link.');
    let sendCaller = true;
    for (let hop = 0; ; hop++) {
      if (o.hosts && !hostAllowed(url.hostname, o.hosts)) {
        return fail('not_allowed', 'That address is not one this library is allowed to use.');
      }
      const address = await pin(url, deps.lookup, hop === 0 ? 'bad_request' : 'not_allowed', guard);
      if (typeof address !== 'string') return address;
      const headers: Record<string, string> = { accept: '*/*' };
      for (const [k, v] of Object.entries(sendCaller ? (o.headers ?? {}) : {})) {
        if (!NEVER_FORWARD.includes(k.toLowerCase())) headers[k.toLowerCase()] = v;
      }
      headers['user-agent'] = deps.userAgent;
      headers['accept-encoding'] = 'identity';
      const reply = await guard.race(deps.request({ url, address, headers, signal: guard.signal }));
      if (REDIRECTS.includes(reply.status)) {
        if (hop >= maxRedirects) {
          return maxRedirects === 0
            ? fail('not_allowed', 'That address sent us somewhere else, which is not allowed here.')
            : fail('upstream', 'That address sent us around in circles.');
        }
        const next = redirectTarget(reply.headers.location, url);
        if (!next) return fail('not_allowed', 'That address sent us to a link that is not allowed.');
        if (next.hostname !== url.hostname) sendCaller = false;
        url = next;
        continue;
      }
      if (reply.status < 200 || reply.status > 299) return statusFailure(reply.status);
      const contentType = (reply.headers['content-type'] ?? '').split(';')[0].trim().toLowerCase();
      if (o.types && !typeAllowed(contentType, o.types)) {
        return fail('not_allowed', 'That link is not the kind of file expected here.');
      }
      const declared = Number(reply.headers['content-length']);
      const tooBig = fail('too_big', 'That file is bigger than this server allows.');
      if (Number.isFinite(declared) && declared > o.maxBytes) return tooBig;
      const bytes = await readCapped(reply.body, o.maxBytes, guard);
      return bytes ? { bytes, contentType, url: url.href } : tooBig;
    }
  }

  return {
    async get(url, options) {
      const ctl = new AbortController();
      let slow = false;
      const stop = () => {
        slow = true;
        ctl.abort();
      };
      const gone = Promise.withResolvers<never>();
      gone.promise.catch(() => undefined);
      ctl.signal.addEventListener('abort', () => gone.reject(new Error('aborted')), { once: true });
      const guard: Guard = { signal: ctl.signal, race: (p) => Promise.race([p, gone.promise]) };
      const timer = setTimeout(stop, options.timeoutMs);
      if (options.signal?.aborted) stop();
      options.signal?.addEventListener('abort', stop, { once: true });
      try {
        return await run(url, options, guard);
      } catch {
        return slow ? fail('upstream', 'The library took too long to answer.') : fail('offline', 'Could not connect to that address.');
      } finally {
        clearTimeout(timer);
        options.signal?.removeEventListener('abort', stop);
        ctl.abort(); // closes the socket of a reply that was not read to its end
      }
    },
  };
}

@injectable()
export class SafeFetchService implements ISafeFetch {
  private readonly safe: ISafeFetch;

  constructor(@inject(MODELS_TYPES.SourceEnv) env: IModelSourceEnv) {
    this.safe = createSafeFetch({ lookup: dnsLookup, request: httpsRequest, userAgent: env.userAgent });
  }

  get(url: string, options: SafeGetOptions): Promise<SafeGetReply | Failure> {
    return this.safe.get(url, options);
  }
}
