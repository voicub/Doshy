import {
  BathtubIcon,
  BedIcon,
  BriefcaseIcon,
  BuildingsIcon,
  CameraIcon,
  CarIcon,
  ChartLineIcon,
  CloudSunIcon,
  CookingPotIcon,
  DropIcon,
  FanIcon,
  FlameIcon,
  GaugeIcon,
  HouseIcon,
  LightbulbIcon,
  LightningIcon,
  LockIcon,
  MountainsIcon,
  MusicNotesIcon,
  PaintBrushIcon,
  PlantIcon,
  RowsIcon,
  ShieldCheckIcon,
  SparkleIcon,
  SquaresFourIcon,
  StorefrontIcon,
  TelevisionIcon,
  ThermometerIcon,
  TreeIcon,
  UsersIcon,
  type Icon,
} from '@phosphor-icons/react';

/** The icons a tab (`MobileTab.icon`, a kebab-case id) can have. Pure imports only, so the configurator's picker and the viewer's tab bar share one list. */
const ICONS: { key: string; label: string; Icon: Icon }[] = [
  { key: 'house', label: 'Home', Icon: HouseIcon },
  { key: 'squares-four', label: 'Overview', Icon: SquaresFourIcon },
  { key: 'lightbulb', label: 'Lights', Icon: LightbulbIcon },
  { key: 'lightning', label: 'Energy', Icon: LightningIcon },
  { key: 'users', label: 'People', Icon: UsersIcon },
  { key: 'thermometer', label: 'Climate', Icon: ThermometerIcon },
  { key: 'chart-line', label: 'Graphs', Icon: ChartLineIcon },
  { key: 'camera', label: 'Cameras', Icon: CameraIcon },
  { key: 'blinds', label: 'Blinds', Icon: RowsIcon },
  { key: 'music-notes', label: 'Media', Icon: MusicNotesIcon },
  { key: 'television', label: 'TV', Icon: TelevisionIcon },
  { key: 'cloud-sun', label: 'Weather', Icon: CloudSunIcon },
  { key: 'shield-check', label: 'Security', Icon: ShieldCheckIcon },
  { key: 'lock', label: 'Locks', Icon: LockIcon },
  { key: 'bed', label: 'Bedroom', Icon: BedIcon },
  { key: 'cooking-pot', label: 'Kitchen', Icon: CookingPotIcon },
  { key: 'bathtub', label: 'Bathroom', Icon: BathtubIcon },
  { key: 'car', label: 'Car', Icon: CarIcon },
  { key: 'plant', label: 'Garden', Icon: PlantIcon },
  { key: 'drop', label: 'Water', Icon: DropIcon },
  { key: 'flame', label: 'Heating', Icon: FlameIcon },
  { key: 'fan', label: 'Air', Icon: FanIcon },
  { key: 'gauge', label: 'Sensors', Icon: GaugeIcon },
  { key: 'sparkle', label: 'Scenes', Icon: SparkleIcon },
];

export const TAB_ICONS: { key: string; label: string }[] = ICONS.map(({ key, label }) => ({
  key,
  label,
}));

/** Older dashboards give a tab the dashboard's own icon (a plan icon id): they still draw. */
const PLAN_ALIASES: Record<string, Icon> = {
  building: BuildingsIcon,
  garden: TreeIcon,
  office: BriefcaseIcon,
  cabin: MountainsIcon,
  garage: CarIcon,
  studio: PaintBrushIcon,
  shop: StorefrontIcon,
};

/** The glyph of a tab icon id; an id this version does not know shows the squares. */
export const tabIcon = (key: string): Icon =>
  ICONS.find((i) => i.key === key)?.Icon ?? PLAN_ALIASES[key] ?? SquaresFourIcon;
