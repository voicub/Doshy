import {
  CloudFogIcon,
  CloudIcon,
  CloudLightningIcon,
  CloudMoonIcon,
  CloudRainIcon,
  CloudSnowIcon,
  CloudSunIcon,
  MoonStarsIcon,
  SunIcon,
  WindIcon,
  type Icon,
} from '@phosphor-icons/react';

const BY_CONDITION: Record<string, Icon> = {
  sunny: SunIcon,
  'clear-night': MoonStarsIcon,
  partlycloudy: CloudSunIcon,
  cloudy: CloudIcon,
  fog: CloudFogIcon,
  hail: CloudSnowIcon,
  lightning: CloudLightningIcon,
  'lightning-rainy': CloudLightningIcon,
  pouring: CloudRainIcon,
  rainy: CloudRainIcon,
  snowy: CloudSnowIcon,
  'snowy-rainy': CloudSnowIcon,
  windy: WindIcon,
  'windy-variant': WindIcon,
};

/** The picture of a Home Assistant weather condition (an unknown one shows a night cloud). */
export const weatherIcon = (condition: string | undefined): Icon =>
  BY_CONDITION[condition ?? ''] ?? CloudMoonIcon;
