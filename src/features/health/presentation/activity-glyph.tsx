'use client';
import {
  CarSimpleIcon,
  PersonSimpleBikeIcon,
  PersonSimpleIcon,
  PersonSimpleRunIcon,
  PersonSimpleWalkIcon,
} from '@phosphor-icons/react';
import type { ActivityWord } from '@/features/health/domain/health-metrics.constants';

const ICONS = {
  walking: PersonSimpleWalkIcon,
  running: PersonSimpleRunIcon,
  cycling: PersonSimpleBikeIcon,
  automotive: CarSimpleIcon,
  stationary: PersonSimpleIcon,
  unknown: PersonSimpleIcon,
} as const;

export const ACTIVITY_LABEL: Record<ActivityWord, string> = {
  walking: 'Walking',
  running: 'Running',
  cycling: 'Cycling',
  automotive: 'In a vehicle',
  stationary: 'Still',
  unknown: 'Unknown',
};

/** The motion activity of a phone as a small glyph (walking, running, cycling, in a vehicle, still). The word is always next to it or in `title`, never colour alone. */
export default function ActivityGlyph({ word, size = 14 }: { word: ActivityWord; size?: number }) {
  const Icon = ICONS[word];
  return <Icon size={size} aria-label={ACTIVITY_LABEL[word]} role="img" className="hlt-glyph" />;
}
