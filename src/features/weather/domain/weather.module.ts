import { ContainerModule, type ContainerModuleLoadOptions } from 'inversify';
import { WeatherHttpRepository } from '@/features/weather/data/weather.http.repository';
import type { IWeatherRepository } from './weather.repository.interface';
import { WEATHER_TYPES } from './weather.types';

export const WeatherModule = new ContainerModule((options: ContainerModuleLoadOptions) => {
  options.bind<IWeatherRepository>(WEATHER_TYPES.WeatherRepository).to(WeatherHttpRepository);
});
