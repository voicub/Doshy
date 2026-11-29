import {
  BriefcaseIcon,
  BuildingsIcon,
  CarIcon,
  HouseIcon,
  MountainsIcon,
  PaintBrushIcon,
  StorefrontIcon,
  TreeIcon,
  type Icon,
} from '@phosphor-icons/react';

/** What a plan can look like in the lists: a handful of icons and colours, so choosing is a tap, not a search. Keys are what the server stores. */
export const PLAN_ICONS: { key: string; label: string; Icon: Icon }[] = [
  { key: 'house', label: 'House', Icon: HouseIcon },
  { key: 'building', label: 'Building', Icon: BuildingsIcon },
  { key: 'garden', label: 'Garden', Icon: TreeIcon },
  { key: 'office', label: 'Office', Icon: BriefcaseIcon },
  { key: 'cabin', label: 'Cabin', Icon: MountainsIcon },
  { key: 'garage', label: 'Garage', Icon: CarIcon },
  { key: 'studio', label: 'Studio', Icon: PaintBrushIcon },
  { key: 'shop', label: 'Shop', Icon: StorefrontIcon },
];

export const PLAN_COLORS: { value: string; label: string }[] = [
  { value: '#5ad7ff', label: 'Cyan' },
  { value: '#4fe3a1', label: 'Green' },
  { value: '#ffd166', label: 'Amber' },
  { value: '#ff8f6b', label: 'Orange' },
  { value: '#ff7ab6', label: 'Pink' },
  { value: '#b69cff', label: 'Violet' },
  { value: '#9fb3c0', label: 'Grey' },
];

/** A plan's icon in its colour. An icon the app does not know (a file from a newer version) shows the house. */
export function PlanGlyph({
  icon,
  color,
  size = 18,
}: {
  icon: string;
  color: string;
  size?: number;
}) {
  const Glyph = PLAN_ICONS.find((i) => i.key === icon)?.Icon ?? HouseIcon;
  return (
    <span className="pg" style={color ? { color } : undefined}>
      <Glyph size={size} aria-hidden />
    </span>
  );
}
