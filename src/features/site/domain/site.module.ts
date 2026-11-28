import { ContainerModule, type ContainerModuleLoadOptions } from 'inversify';
import { SiteCityHttpRepository } from '@/features/site/data/site-city.http.repository';
import { SiteDataHttpRepository } from '@/features/site/data/site-data.http.repository';
import { SiteExternalHttpRepository } from '@/features/site/data/site-external.http.repository';
import { SitePhotoHttpRepository } from '@/features/site/data/site-photo.http.repository';
import type { ISiteCityClient } from '@/features/site/domain/site-city.http.repository.interface';
import type { ISiteDataClient } from '@/features/site/domain/site-data.http.repository.interface';
import type { ISiteExternalClient } from '@/features/site/domain/site-external.http.repository.interface';
import type { ISitePhotoClient } from '@/features/site/domain/site-photo.http.repository.interface';
import { SITE_TYPES } from '@/features/site/domain/site.types';

/** Browser bindings of the site feature: the HTTP clients its stores resolve. */
export const SiteModule = new ContainerModule((options: ContainerModuleLoadOptions) => {
  options.bind<ISiteDataClient>(SITE_TYPES.DataClient).to(SiteDataHttpRepository);
  options.bind<ISiteExternalClient>(SITE_TYPES.ExternalClient).to(SiteExternalHttpRepository);
  options.bind<ISiteCityClient>(SITE_TYPES.CityClient).to(SiteCityHttpRepository);
  options.bind<ISitePhotoClient>(SITE_TYPES.PhotoClient).to(SitePhotoHttpRepository);
});
