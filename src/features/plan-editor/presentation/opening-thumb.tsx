import type { ReactNode } from 'react';
import type { OpeningStyle } from '@/features/plans/domain/plan.model';
import { DOOR_ICONS } from './opening-thumb-doors';
import { WINDOW_ICONS } from './opening-thumb-windows';

const ICONS: Record<OpeningStyle, ReactNode> = { ...DOOR_ICONS, ...WINDOW_ICONS };

export default function OpeningThumb({ style, size = 56 }: { style: OpeningStyle; size?: number }) {
  return (
    <svg
      viewBox="0 0 48 48"
      width={size}
      height={size}
      aria-hidden
      focusable={false}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.25}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {ICONS[style]}
    </svg>
  );
}
