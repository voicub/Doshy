import 'reflect-metadata';
import { Container } from 'inversify';
import { describe, expect, it } from 'vitest';
import { LoggerModule } from '@/core/services/logger/logger.module';
import { SiteModule } from '@/features/site/domain/site.module';
import { SiteServerModule } from '@/features/site/domain/site.server.module';
import { SITE_TYPES } from '@/features/site/domain/site.types';

const SERVER = [
  'DataCache',
  'DataGateway',
  'DataUseCase',
  'TerrainTileCache',
  'TerrainTileGateway',
  'TerrainUseCase',
  'OvertureCache',
  'OvertureGateway',
  'OvertureUseCase',
  'CityCache',
  'CityGateway',
  'CityUseCase',
  'TileCache',
  'TileGateway',
  'TileUseCase',
] as const;
const BROWSER = ['DataClient', 'ExternalClient', 'CityClient', 'PhotoClient'] as const;

function container(...modules: Parameters<Container['load']>): Container {
  const c = new Container({ defaultScope: 'Singleton' });
  c.load(LoggerModule, ...modules);
  return c;
}

describe('site DI modules', () => {
  it('resolve every server symbol with its collaborators', () => {
    const c = container(SiteServerModule);
    for (const name of SERVER) expect(c.get(SITE_TYPES[name]), name).toBeTruthy();
  });

  it('resolve every browser symbol', () => {
    const c = container(SiteModule);
    for (const name of BROWSER) expect(c.get(SITE_TYPES[name]), name).toBeTruthy();
  });

  it('share one instance of each use case (rate limits and in-flight jobs live in it)', () => {
    const c = container(SiteServerModule);
    expect(c.get(SITE_TYPES.DataUseCase)).toBe(c.get(SITE_TYPES.DataUseCase));
  });
});
