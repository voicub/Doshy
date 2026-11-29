'use client';
import { styleOf } from '@/features/plans/domain/openings.utils';
import type { StyleProps } from './opening-parts';
import { Picture } from '@/features/scene3d/presentation/window-parts';
import { Bay, Sliding, TiltTurn } from '@/features/scene3d/presentation/window-sash';
import {
  Arched,
  GlassBlock,
  Round,
  Shopfront,
} from '@/features/scene3d/presentation/window-shapes';

export default function WindowStyles(p: StyleProps) {
  switch (styleOf(p.o)) {
    case 'picture':
      return <Picture p={p} />;
    case 'highWindow':
      return <Picture p={p} high />;
    case 'sliding':
      return <Sliding p={p} />;
    case 'tiltTurn':
      return <TiltTurn p={p} />;
    case 'bay':
      return <Bay p={p} />;
    case 'arched':
      return <Arched p={p} />;
    case 'round':
      return <Round p={p} />;
    case 'glassBlock':
      return <GlassBlock p={p} />;
    case 'shopfront':
      return <Shopfront p={p} />;
    default:
      return null; // casement / twin: the legacy Window draws them
  }
}
