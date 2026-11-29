/** Distance from the wall's a end to the opening's near edge, and from its far edge to the b end (metres). */
export const openingStart = (o: { t: number; width: number }, len: number) =>
  o.t * len - o.width / 2;
export const openingEnd = (o: { t: number; width: number }, len: number) =>
  len - o.t * len - o.width / 2;
/** Inverse of the two above: the centre fraction `t` that puts the opening that far from an end. */
export const tFromStart = (start: number, width: number, len: number) => (start + width / 2) / len;
export const tFromEnd = (end: number, width: number, len: number) => (len - end - width / 2) / len;

type Swing = 'left' | 'right';
type Hinge = 'start' | 'end';

/**
 * Which hand the hinges are on, seen standing on the swing side facing the door. Standing on the left side of a west-to-east
 * wall you face south, west is on your right: so hinge "start" with swing "left" reads as hinge RIGHT.
 */
export const hingeHand = (o: { hinge?: Hinge; swing?: Swing }): Swing =>
  ((o.hinge ?? 'start') === 'start') === ((o.swing ?? 'left') === 'left') ? 'right' : 'left';
/** Inverse of `hingeHand`: the stored `hinge` that puts the hinges on `hand` when the door opens toward `swing`. */
export const hingeForHand = (hand: Swing, swing: Swing): Hinge =>
  (hand === 'right') === (swing === 'left') ? 'start' : 'end';
