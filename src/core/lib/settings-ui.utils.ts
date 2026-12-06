// The Settings list: its sections, their plain-language names, and the one way to open it from anywhere (the Tools sheet, the palette, hints, the first run checklist).
// The panel itself is mounted once by `SettingsHost` (src/app/_shell/settings-host.tsx). Pure apart from `openSettings`, which dispatches a window event.

/** In the order the list shows them: what people change first, then the wall display and Pi group, then the rest. */
export const SETTINGS_SECTIONS = [
  'appearance',
  'accessibility',
  'graphics',
  'screen',
  'notifications',
  'connection',
  'units',
  'data',
] as const;
export type SettingsSection = (typeof SETTINGS_SECTIONS)[number];

export const SECTION_LABEL: Record<SettingsSection, string> = {
  appearance: 'Appearance',
  accessibility: 'Accessibility',
  graphics: 'Graphics',
  screen: 'Wall display and Pi',
  notifications: 'Notifications',
  connection: 'Home Assistant',
  units: 'Units',
  data: 'Data and backups',
};

/** One line under the name in the list. */
export const SECTION_HINT: Record<SettingsSection, string> = {
  appearance: 'Theme, colours and layout',
  accessibility: 'Text size and camera movement',
  graphics: 'How much detail the 3D view draws',
  screen: 'Screensaver, keep screen on, full screen, slideshow',
  notifications: 'Alerts, sound and doors left open',
  connection: 'Connection, device icons, people and Assist',
  units: 'Air pressure and the barometer',
  data: 'Backups, saved versions and files',
};

/** Words the command palette and the Tools search match besides the label. */
export const SETTINGS_KEYWORDS =
  'preferences options appearance theme colours dark light layout accessibility text size larger bigger motion graphics quality eco performance screensaver wake lock keep screen on kiosk full screen wall display raspberry pi notifications alerts beep home assistant connection icons people assist units pressure data backup export import restore';

export const OPEN_SETTINGS_EVENT = 'housey:settings';

export const isSettingsSection = (v: unknown): v is SettingsSection =>
  typeof v === 'string' && (SETTINGS_SECTIONS as readonly string[]).includes(v);

/** The section a window event asks for (`detail.section`), or null for "the first one". */
export function sectionOfEvent(e: Event): SettingsSection | null {
  const detail: unknown = e instanceof CustomEvent ? e.detail : null;
  const section =
    typeof detail === 'object' && detail !== null && 'section' in detail ? detail.section : null;
  return isSettingsSection(section) ? section : null;
}

/** Opens the Settings list, on `section` when given. */
export const openSettings = (section?: SettingsSection) =>
  window.dispatchEvent(new CustomEvent(OPEN_SETTINGS_EVENT, { detail: { section } }));
