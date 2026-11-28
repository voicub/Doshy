import { ContainerModule, type ContainerModuleLoadOptions } from 'inversify';
import { WeatherForecastGateway } from '@/features/weather/data/weather-forecast.gateway';
import { WeatherUseCase } from '@/features/weather/data/weather.usecase';
import type { IWeatherGateway } from '@/features/weather/domain/weather.gateway.interface';
import { WEATHER_TYPES } from '@/features/weather/domain/weather.types';
import type { IWeatherUseCase } from '@/features/weather/domain/weather.usecase.interface';

export const WeatherServerModule = new ContainerModule((options: ContainerModuleLoadOptions) => {
  options.bind<IWeatherGateway>(WEATHER_TYPES.WeatherGateway).to(WeatherForecastGateway);
  options.bind<IWeatherUseCase>(WEATHER_TYPES.WeatherUseCase).to(WeatherUseCase);
});
