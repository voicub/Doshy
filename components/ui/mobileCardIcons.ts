import { ArrowSquareOutIcon, CameraIcon, CloudSunIcon, GaugeIcon, LightbulbIcon, LightningIcon, MusicNotesIcon, NoteIcon, RowsIcon, SparkleIcon, SquaresFourIcon, TableIcon, ThermometerIcon, ToggleLeftIcon, UsersIcon, type Icon } from "@phosphor-icons/react";

/** The Phosphor icon behind a card kind's `icon` (a kebab-case name in lib/mobileCards.ts, which stays free of React). Unknown names show a generic tile. */
const BY_NAME: Record<string, Icon> = {
  "squares-four": SquaresFourIcon, lightbulb: LightbulbIcon, thermometer: ThermometerIcon, blinds: RowsIcon, sparkle: SparkleIcon, users: UsersIcon, camera: CameraIcon,
  "music-notes": MusicNotesIcon, gauge: GaugeIcon, lightning: LightningIcon, "cloud-sun": CloudSunIcon, "toggle-left": ToggleLeftIcon, "arrow-square-out": ArrowSquareOutIcon, note: NoteIcon, table: TableIcon,
};

export const cardIcon = (name: string): Icon => BY_NAME[name] ?? SquaresFourIcon;
