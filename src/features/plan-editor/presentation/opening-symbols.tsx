import { styleOf } from '@/features/plans/domain/openings.utils';
import type { OpeningStyle } from '@/features/plans/domain/plan.model';
import { makeKit, type SymbolProps } from './opening-kit';
import {
  doubleLeaves,
  sidelight,
  slidingGlass,
  pocket,
  folding,
  arch,
  passage,
  garageSectional,
  garageRoller,
  twin,
  singleDoor,
} from './opening-door-symbols';
import type { Draw } from './opening-door-symbols';
import {
  plainWindow,
  sliding,
  tiltTurn,
  bay,
  arched,
  round,
  glassBlock,
  shopfront,
  casement,
} from './opening-window-symbols';

/** How each style is drawn; a style not listed here (the plain single door) uses `singleDoor`. */
const DRAW: Partial<Record<OpeningStyle, Draw>> = {
  double: (k) => doubleLeaves(k, false),
  french: (k) => doubleLeaves(k, true),
  sidelight,
  slidingGlass,
  pocket,
  folding,
  arch,
  passage,
  garageSectional,
  garageRoller,
  twin,
  picture: (k) => plainWindow(k, false),
  highWindow: (k) => plainWindow(k, true),
  sliding,
  tiltTurn,
  bay,
  arched,
  round,
  glassBlock,
  shopfront,
  casement,
};

/** The plan symbol of one opening, drawn inside OpeningMark's group: leaf and swing arc for doors, glazing lines for windows. */
export function OpeningSymbol(p: SymbolProps) {
  const draw = DRAW[styleOf(p.o)] ?? singleDoor;
  return <>{draw(makeKit(p))}</>;
}
