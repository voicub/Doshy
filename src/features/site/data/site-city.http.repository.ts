// The browser's side of the city model: a Vectiler run asked from this app's server (route src/app/api/site/city), a file the owner imported (a resource of kind "city",
// src/features/models/data/resources.sqlite.repository.ts, so it is stored, backed up and served like every other file), and the import of such a file.
import { injectable } from 'inversify';
import { ApiError, NetError } from '@/core/services/db/db-http.utils';
import { fetchResourceFile, putResource } from '@/core/services/db/db-resources.utils';
import type { ISiteCityClient } from '@/features/site/domain/site-city.http.repository.interface';
import type { CityLoaded, CityPlace } from '@/features/site/domain/site-city-loaded.model';
import { parseObj } from '@/features/site/domain/site-city-obj.utils';
import {
  gzip,
  placeProblem,
  unpack,
  type CityWant,
} from '@/features/site/domain/site-city-state.utils';
import { CITY_META_HEADER, isCityMeta, type CityFile } from '@/features/site/domain/site-city.model';

const FETCH_TIMEOUT_MS = 330_000; // the server allows a Vectiler run 120 s, and runs one at a time: a queue of runs can wait a few minutes
const NOT_HERE =
  'The city model file is not on this server any more. It may have been deleted under Data and backups: import it again, or choose OpenStreetMap.';
/** Larger than this before packing is refused outright: it would not fit a phone's memory when drawn. (The database's own limit is 25 MB packed.) */
const MAX_IMPORT_BYTES = 200 * 1024 * 1024;

/** A fresh resource id: letters, digits and dashes only (the database's rule), unique per import. */
const newId = () => `city-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

const placed = (p: CityPlace) =>
  p.x !== undefined && p.y !== undefined ? { x: p.x, y: p.y } : {};

@injectable()
export class SiteCityHttpRepository implements ISiteCityClient {
  async load(want: CityWant, fresh: boolean, signal: AbortSignal): Promise<Omit<CityLoaded, 'key'>> {
    return want.from === 'file' ? this.loadFile(want.file) : this.loadVectiler(want.url, fresh, signal);
  }

  /**
   * Check, pack and store the file. Throws an Error whose message is a sentence to show: not an OBJ, nothing in it, too large, the server refused it (no room), unreachable.
   * The packed bytes are what the server keeps; an OBJ is mostly repeated digits, so it shrinks 5 to 8 times.
   */
  async importFile(file: File, place: CityPlace): Promise<CityFile> {
    const bad = placeProblem(place.z, place.x ?? null, place.y ?? null);
    if (bad) throw new Error(bad);
    if (file.size > MAX_IMPORT_BYTES)
      throw new Error(
        'That file is too large to draw (over 200 MB). Make the model from fewer tiles.',
      );
    const bytes = new Uint8Array(await file.arrayBuffer());
    await parseObj(bytes); // throws a sentence when it is not a usable OBJ
    const packed = typeof CompressionStream === 'undefined' ? bytes : await gzip(bytes);
    const id = newId();
    const name = file.name.slice(0, 120) || 'city model.obj';
    try {
      await putResource(
        {
          id,
          kind: 'city',
          mime: 'application/octet-stream',
          name,
          meta: { z: place.z, ...placed(place), bytes: bytes.length },
        },
        packed,
      );
    } catch (e) {
      throw new Error(
        e instanceof ApiError || e instanceof NetError
          ? e.message
          : 'The city model could not be kept.',
      );
    }
    return { id, name, z: place.z, ...placed(place) };
  }

  private async loadFile(want: CityFile): Promise<Omit<CityLoaded, 'key'>> {
    let file: { mime: string; buf: ArrayBuffer } | null;
    try {
      file = await fetchResourceFile(want.id);
    } catch (e) {
      throw new Error(
        e instanceof NetError || e instanceof ApiError
          ? e.message
          : 'The city model file could not be read.',
      );
    }
    if (!file) throw new Error(NOT_HERE);
    const obj = await parseObj(await unpack(new Uint8Array(file.buf)));
    const { x, y } = want;
    return {
      obj,
      z: want.z,
      origin: x === undefined || y === undefined ? undefined : { x, y },
      terrain: true,
      from: 'file',
    };
  }

  private async loadVectiler(
    url: string,
    fresh: boolean,
    signal: AbortSignal,
  ): Promise<Omit<CityLoaded, 'key'>> {
    const res = await fetch(`${url}${fresh ? '&fresh=1' : ''}`, {
      cache: 'no-store',
      signal: AbortSignal.any([signal, AbortSignal.timeout(FETCH_TIMEOUT_MS)]),
    });
    if (!res.ok) {
      const body: unknown = await res.json().catch(() => null);
      throw new Error(
        body && typeof body === 'object' && 'error' in body && typeof body.error === 'string'
          ? body.error
          : 'The city model could not be loaded.',
      );
    }
    const meta: unknown = JSON.parse(res.headers.get(CITY_META_HEADER) ?? 'null');
    if (!isCityMeta(meta))
      throw new Error('The city model came back in a form this version does not understand.');
    const obj = await parseObj(new Uint8Array(await res.arrayBuffer()));
    return {
      obj,
      z: meta.z,
      origin: { x: meta.x, y: meta.y },
      terrain: meta.terrain,
      from: 'vectiler',
    };
  }
}
