// The words that say what a Home Assistant switch IS. One data table per family, read by src/features/devices/domain/entity-class.utils.ts; the test of that file checks every row.
// Text is compared lower case with accents removed (Lüfter -> lufter), cut into words at everything that is not a letter or digit.
//   word:   the whole word, or its plural with an s ("fan", "fans")
//   prefix: a word that starts with it ("heiz" -> "heizung")
//   within: a word that contains it (compounds: "badlufter", "abluftventilator"); only for terms of five letters or more

export type TermMode = 'word' | 'prefix' | 'within';
export type Term = {
  term: string;
  mode: TermMode;
  /** Languages it comes from, and a real example, so a row can be judged without running anything. */
  langs: string;
  example: string;
};

const t = (term: string, mode: TermMode, langs: string, example: string): Term => ({
  term,
  mode,
  langs,
  example,
});

/** A fan, extractor or hood. Never a light, even when the plan draws the entity as a ceiling light. */
export const FAN_TERMS: readonly Term[] = [
  t('fan', 'word', 'en de', 'Fan'),
  t('vent', 'word', 'en', 'Bathroom vent'),
  t('hood', 'word', 'en', 'Cooker hood'),
  t('hota', 'word', 'ro', 'Hota bucatarie'),
  t('extract', 'within', 'en es fr ro', 'Extractor, extracteur'),
  t('exhaust', 'within', 'en', 'Exhaust'),
  t('aerator', 'within', 'en', 'Aerator'),
  t('ventilat', 'within', 'en ro fr it', 'Ventilation, ventilator, ventilatie, ventilateur'),
  t('ventilad', 'within', 'es', 'Ventilador'),
  t('ventola', 'within', 'it', 'Ventola'),
  t('estratt', 'within', 'it', 'Estrattore'),
  t('lufter', 'within', 'de', 'Lüfter'),
  t('luftung', 'within', 'de', 'Lüftung'),
  t('abluft', 'within', 'de', 'Abluft'),
];

/** What a fixture is called. A switch whose name or id says one of these is a light. */
export const LIGHT_TERMS: readonly Term[] = [
  t('light', 'within', 'en', 'Light, lights, nightlight'),
  t('lamp', 'within', 'en de ro fr it es', 'Lamp, Lampe, lampa, lampada, lampara'),
  t('led', 'word', 'en', 'LED'),
  t('bulb', 'within', 'en', 'Bulb'),
  t('sconce', 'within', 'en', 'Sconce'),
  t('chandelier', 'within', 'en', 'Chandelier'),
  t('pendant', 'within', 'en', 'Pendant'),
  t('licht', 'within', 'de', 'Licht'),
  t('leucht', 'within', 'de', 'Leuchte'),
  t('beleucht', 'within', 'de', 'Beleuchtung'),
  t('lumin', 'within', 'ro it', 'Lumina'),
  t('lumiere', 'within', 'fr', 'Lumière'),
  t('plafonnier', 'within', 'fr', 'Plafonnier'),
  t('eclairage', 'within', 'fr', 'Éclairage'),
  t('veioz', 'within', 'ro', 'Veioza'),
  t('lustr', 'prefix', 'ro', 'Lustra'),
  t('bec', 'word', 'ro', 'Bec'),
  t('luz', 'word', 'es', 'Luz'),
  t('luces', 'word', 'es', 'Luces'),
  t('bombilla', 'within', 'es', 'Bombilla'),
  t('luce', 'word', 'it', 'Luce'),
  t('luci', 'word', 'it', 'Luci'),
];

/** Something that heats. Not a light either, even on a light fixture. */
export const HEATER_TERMS: readonly Term[] = [
  t('heat', 'prefix', 'en', 'Heater, heating, heat pump'),
  t('radiator', 'within', 'en', 'Radiator'),
  t('boiler', 'within', 'en', 'Boiler'),
  t('furnace', 'within', 'en', 'Furnace'),
  t('heiz', 'prefix', 'de', 'Heizung'),
  t('chauff', 'prefix', 'fr', 'Chauffage'),
  t('calefac', 'prefix', 'es', 'Calefacción'),
  t('riscald', 'prefix', 'it', 'Riscaldamento'),
  t('calorifer', 'prefix', 'ro', 'Calorifer'),
  t('centrala', 'word', 'ro', 'Centrala'),
];

/** A smart plug or socket: what it drives is not known, so it only counts as a light when its plan piece is a light fixture. */
export const OUTLET_TERMS: readonly Term[] = [
  t('plug', 'within', 'en', 'Smart plug'),
  t('socket', 'within', 'en', 'Socket'),
  t('outlet', 'within', 'en', 'Outlet'),
  t('steckdose', 'within', 'de', 'Steckdose'),
  t('zwischenstecker', 'within', 'de', 'Zwischenstecker'),
  t('enchufe', 'within', 'es', 'Enchufe'),
  t('priza', 'prefix', 'ro', 'Priza'),
  t('prise', 'word', 'fr', 'Prise'),
  t('presa', 'word', 'it', 'Presa'),
];
