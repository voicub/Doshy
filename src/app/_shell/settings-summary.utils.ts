// Pure: the "right now" list at the top of the Wall display and Pi section: the four things that decide how a screen on the wall behaves, each with what it means.

export type SummaryRow = {
  id: 'quality' | 'kiosk' | 'wake' | 'saver';
  label: string;
  value: string;
  note: string;
};

export type SummaryFacts = {
  /** The name of the quality tier in use ("Eco", "Balanced"). */
  tier: string;
  /** The tier was picked by the person; false = Doshy chose it for this device. */
  manualTier: boolean;
  kiosk: boolean;
  /** Keep the screen on is in effect (the person's choice, or the kiosk default). */
  keepOn: boolean;
  /** Minutes before the screensaver; 0 = off. */
  saverMinutes: number;
  /** The wall display slideshow replaces the dark screensaver. */
  wall: boolean;
};

/** One row per setting, value first in plain words, then one sentence on why it matters on a Raspberry Pi or a wall panel. */
export function screenSummary(f: SummaryFacts): SummaryRow[] {
  return [
    {
      id: 'quality',
      label: 'Quality',
      value: f.manualTier ? f.tier : `${f.tier} (automatic)`,
      note: 'The biggest effect on a Raspberry Pi: Eco keeps it cool and quiet.',
    },
    {
      id: 'kiosk',
      label: 'Kiosk mode',
      value: f.kiosk ? 'On' : 'Off',
      note: f.kiosk
        ? 'Developer tools are hidden and the screen stays awake. It is on because the address has ?kiosk=1, or Doshy runs full screen or as an installed app.'
        : 'Add ?kiosk=1 to the address, or install Doshy as an app, for a screen nobody manages by hand.',
    },
    {
      id: 'wake',
      label: 'Keep screen on',
      value: f.keepOn ? 'On' : 'Off',
      note: 'Stops the screen switching itself off.',
    },
    {
      id: 'saver',
      label: f.wall ? 'Wall display' : 'Screensaver',
      value: f.wall ? 'On' : f.saverMinutes > 0 ? `After ${f.saverMinutes} min` : 'Off',
      note: f.wall
        ? 'A slideshow of your home replaces the dark screensaver.'
        : 'Protects the screen when nobody touches it.',
    },
  ];
}
