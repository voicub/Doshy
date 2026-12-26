import { fail } from '@/features/models/domain/model-library.errors';
import type { Failure } from '@/features/models/domain/model-library.model';
import type {
  ISafeFetch,
  SafeGetOptions,
  SafeGetReply,
} from '@/features/models/domain/safe-fetch.service.interface';

type Answer = SafeGetReply | Failure | ((url: string, options: SafeGetOptions) => SafeGetReply | Failure);

/**
 * An in-memory `ISafeFetch` for the source tests: no network. Register what a URL answers (`json`, `bytes`, `failure`, or `on` for a function),
 * ask for anything else and it answers `no_match` (404), like a library does. Every call is kept in `calls` (with the options, so a test can check
 * which headers and host list a source sent, and that a key never reached a URL).
 */
export class FakeSafeFetch implements ISafeFetch {
  readonly calls: { url: string; options: SafeGetOptions }[] = [];
  private readonly answers: { match: string | RegExp; answer: Answer }[] = [];

  on(match: string | RegExp, answer: Answer): this {
    this.answers.unshift({ match, answer });
    return this;
  }

  json(match: string | RegExp, body: unknown): this {
    return this.on(match, {
      bytes: new TextEncoder().encode(JSON.stringify(body)),
      contentType: 'application/json',
      url: typeof match === 'string' ? match : '',
    });
  }

  bytes(match: string | RegExp, bytes: Uint8Array, contentType = 'application/octet-stream'): this {
    return this.on(match, { bytes, contentType, url: typeof match === 'string' ? match : '' });
  }

  failure(match: string | RegExp, f: Failure): this {
    return this.on(match, f);
  }

  urls(): string[] {
    return this.calls.map((c) => c.url);
  }

  async get(url: string, options: SafeGetOptions): Promise<SafeGetReply | Failure> {
    this.calls.push({ url, options });
    const found = this.answers.find((a) =>
      typeof a.match === 'string' ? a.match === url : a.match.test(url),
    );
    if (!found) return fail('no_match', 'That file is not there.');
    return typeof found.answer === 'function' ? found.answer(url, options) : found.answer;
  }
}
