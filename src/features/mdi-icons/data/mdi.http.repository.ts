// Browser-safe transport only: no server imports, React, storage or ambient I/O at import time.
import { injectable } from 'inversify';
import { isRecord } from '@/core/utils/guards.utils';
import type {
  IMdiClient,
  MdiBatch,
} from '@/features/mdi-icons/domain/mdi.http.repository.interface';
import {
  cleanMdiIcon,
  isMdiName,
  namesOf,
  searchTerm,
} from '@/features/mdi-icons/domain/mdi.utils';

const MAX_BATCH = 40;
const SEARCH_LIMIT = 48;
const MAX_FOUND = 96;

/** Guests never contact even our proxy. All returned SVG is checked again before entering browser memory. */
@injectable()
export class MdiHttpRepository implements IMdiClient {
  async fetchBatch(names: readonly string[], guest: boolean): Promise<MdiBatch> {
    const valid = [...new Set(names.filter(isMdiName))].slice(0, MAX_BATCH);
    if (guest || !valid.length) return { icons: {}, off: false };
    const res = await fetch(`/api/icons/mdi?names=${valid.join(',')}`);
    if (res.status === 403) return { icons: {}, off: true };
    if (!res.ok) throw new Error('Icons could not be downloaded right now.');
    const raw: unknown = await res.json();
    const icons = isRecord(raw) && isRecord(raw.icons) ? raw.icons : {};
    return {
      icons: Object.fromEntries(
        valid.flatMap((name) => {
          const icon = Object.hasOwn(icons, name) ? cleanMdiIcon(icons[name]) : null;
          return icon ? [[name, icon]] : [];
        }),
      ),
      off: false,
    };
  }

  async search(term: string, guest: boolean, signal?: AbortSignal): Promise<string[]> {
    const word = searchTerm(term);
    if (guest || !word) return [];
    const res = await fetch(`/api/icons/search?q=${encodeURIComponent(word)}&limit=${SEARCH_LIMIT}`, {
      signal,
    });
    if (!res.ok)
      throw new Error(
        res.status === 403
          ? 'Icon downloads are switched off on this server.'
          : 'Icons could not be searched right now.',
      );
    const raw: unknown = await res.json();
    const names = isRecord(raw) && Array.isArray(raw.names) ? raw.names : [];
    return (
      namesOf(names.filter((n): n is string => typeof n === 'string').join(','), MAX_FOUND) ?? []
    );
  }
}
