import { ArrowSquareOutIcon, BrowsersIcon, CameraIcon, ChartLineIcon, ClockIcon, CloudSunIcon, GaugeIcon, LightbulbIcon, LightningIcon, MusicNotesIcon, NoteIcon, RowsIcon, SparkleIcon, SpeedometerIcon, SquaresFourIcon, TableIcon, ThermometerIcon, ToggleLeftIcon, TrendUpIcon, UsersIcon, UsersThreeIcon, type Icon } from "@phosphor-icons/react";

/** The Phosphor icon behind a card kind's `icon` (a kebab-case name in src/lib/mobileCards.ts, which stays free of React). Unknown names show a generic tile. */
const BY_NAME: Record<string, Icon> = {
  "squares-four": SquaresFourIcon, lightbulb: LightbulbIcon, thermometer: ThermometerIcon, blinds: RowsIcon, sparkle: SparkleIcon, users: UsersIcon, camera: CameraIcon,
  "music-notes": MusicNotesIcon, gauge: GaugeIcon, lightning: LightningIcon, "cloud-sun": CloudSunIcon, "toggle-left": ToggleLeftIcon, "arrow-square-out": ArrowSquareOutIcon, note: NoteIcon, table: TableIcon,
  "chart-line": ChartLineIcon, speedometer: SpeedometerIcon, "trend-up": TrendUpIcon, "users-three": UsersThreeIcon, clock: ClockIcon, browsers: BrowsersIcon,
};

export const cardIcon = (name: string): Icon => BY_NAME[name] ?? SquaresFourIcon;
