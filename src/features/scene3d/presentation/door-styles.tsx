'use client';
import { frameColor, styleOf } from '@/features/plans/domain/openings.utils';
import { BAR, type StyleProps } from './opening-parts';
import { Frame } from '@/features/scene3d/presentation/door-parts';
import { Pocket, SlidingGlass } from '@/features/scene3d/presentation/door-sliding';
import { GarageRoller, GarageSectional } from '@/features/scene3d/presentation/door-garage';
import { Arch, Double, French, Sidelight } from '@/features/scene3d/presentation/door-swing';
import { Folding, Gate } from '@/features/scene3d/presentation/door-folding-gate';

export default function DoorStyles(p: StyleProps) {
  switch (styleOf(p.o)) {
    case 'double':
      return <Double {...p} />;
    case 'slidingGlass':
      return <SlidingGlass {...p} />;
    case 'pocket':
      return <Pocket {...p} />;
    case 'french':
      return <French {...p} />;
    case 'arch':
      return <Arch {...p} />;
    case 'passage':
      return <Frame p={p} color={frameColor(p.o)} trim={BAR * 0.7} threshold={false} />;
    case 'garageSectional':
      return <GarageSectional {...p} />;
    case 'garageRoller':
      return <GarageRoller {...p} />;
    case 'sidelight':
      return <Sidelight {...p} />;
    case 'folding':
      return <Folding {...p} />;
    case 'gate':
    case 'wicket':
      return <Gate {...p} color={frameColor(p.o)} />;
    default:
      return null; // "single" is the legacy Door
  }
}
