import { FakeBase } from '@test/support/fake-base';
import {
  makeOvertureAnswer,
  makeTerrainAnswer,
} from '@test/features/site/domain/site-external.fixture';
import type { ISiteExternalClient } from '@/features/site/domain/site-external.http.repository.interface';
import type {
  Outcome,
  OvertureAnswer,
  TerrainAnswer,
} from '@/features/site/domain/site-external.utils';

/** Like the real client it never rejects: a failure is an outcome (set `terrainOutcome` / `overtureOutcome`). */
export class FakeSiteExternalClient
  extends FakeBase<keyof ISiteExternalClient>
  implements ISiteExternalClient
{
  terrainOutcome: Outcome<TerrainAnswer> = { state: 'ok', value: makeTerrainAnswer() };
  overtureOutcome: Outcome<OvertureAnswer> = { state: 'ok', value: makeOvertureAnswer() };

  async terrain(
    lat: number,
    lon: number,
    radius: number,
    n: number,
    signal: AbortSignal,
  ): Promise<Outcome<TerrainAnswer>> {
    await this.enter('terrain', [lat, lon, radius, n, signal]);
    return this.terrainOutcome;
  }

  async overture(
    lat: number,
    lon: number,
    radius: number,
    signal: AbortSignal,
  ): Promise<Outcome<OvertureAnswer>> {
    await this.enter('overture', [lat, lon, radius, signal]);
    return this.overtureOutcome;
  }
}
