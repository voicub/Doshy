// Things whose length people already know, offered as one tap while setting the scale of a picture. Widths differ between countries and builders: they are starting
// points and the text says to measure your own when you can.
export type KnownSize = { id: string; label: string; metres: number };

export const KNOWN_SIZES: readonly KnownSize[] = [
  { id: 'door-80', label: 'Door, 80 cm', metres: 0.8 },
  { id: 'door-90', label: 'Door, 90 cm', metres: 0.9 },
  { id: 'door-100', label: 'Front door, 100 cm', metres: 1.0 },
  { id: 'window-120', label: 'Window, 120 cm', metres: 1.2 },
  { id: 'a4-long', label: 'A4 sheet, long side', metres: 0.297 },
  { id: 'a4-short', label: 'A4 sheet, short side', metres: 0.21 },
];
