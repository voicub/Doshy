import { FakeBase } from '@test/support/fake-base';
import type { CityLoaded, CityPlace } from '@/features/site/domain/site-city-loaded.model';
import type { CityWant } from '@/features/site/domain/site-city-state.utils';
import type { ISiteCityClient } from '@/features/site/domain/site-city.http.repository.interface';
import type { CityFile } from '@/features/site/domain/site-city.model';

const EMPTY_OBJ: CityLoaded['obj'] = {
  pos: new Float32Array(0),
  tris: new Uint32Array(0),
  meshes: [],
};

/** Loads an empty model for whatever is asked (a file counts as having ground height, a Vectiler run as the server says), and keeps imported files. */
export class FakeSiteCityClient extends FakeBase<keyof ISiteCityClient> implements ISiteCityClient {
  readonly imported: CityFile[] = [];

  async load(
    want: CityWant,
    fresh: boolean,
    signal: AbortSignal,
  ): Promise<Omit<CityLoaded, 'key'>> {
    await this.enter('load', [want, fresh, signal]);
    signal.throwIfAborted();
    return want.from === 'file'
      ? { obj: EMPTY_OBJ, z: want.file.z, terrain: true, from: 'file' }
      : { obj: EMPTY_OBJ, z: 16, origin: { x: 1, y: 2 }, terrain: false, from: 'vectiler' };
  }

  async importFile(file: File, place: CityPlace): Promise<CityFile> {
    await this.enter('importFile', [file, place]);
    const stored: CityFile = { id: `city-${this.imported.length + 1}`, name: file.name, ...place };
    this.imported.push(stored);
    return stored;
  }
}
