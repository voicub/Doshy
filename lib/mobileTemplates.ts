import { newCardId, cleanMobileCards, MAX_ROOMS, type MobileCard, type MobileCardKind, type MobileDashboard } from "./mobile.ts";

/**
 * Starting points for a new mobile dashboard. A card with no entities shows everything of its kind ("all your lights", lib/mobileCards.ts `emptyMeans`), so a
 * template needs no knowledge of the home: it picks kinds, sizes and order. When a plan is linked, its rooms are listed in the Rooms card by id. Pure.
 */

export type MobileTemplateId = "blank" | "overview" | "lights" | "rooms" | "climate" | "security" | "sensors-table";
export type MobileTemplate = { id: MobileTemplateId; label: string; hint: string; name: string };

export const MOBILE_TEMPLATES: MobileTemplate[] = [
  { id: "blank", label: "Blank", hint: "Start empty and add what you want.", name: "My dashboard" },
  { id: "overview", label: "Overview", hint: "People, rooms, scenes, lights and climate on one screen.", name: "Overview" },
  { id: "lights", label: "Lights", hint: "Every light, with dimming, and your scenes.", name: "Lights" },
  { id: "rooms", label: "Rooms", hint: "A tile per room, then lights, climate and blinds.", name: "Rooms" },
  { id: "climate", label: "Climate", hint: "Thermostats, sensors and the weather.", name: "Climate" },
  { id: "sensors-table", label: "Sensor table", hint: "Every sensor in one sortable table, with the weather on top.", name: "Sensors" },
  { id: "security", label: "Security", hint: "Cameras, who is home, doors and windows, blinds.", name: "Security" },
];

export const isTemplateId = (v: unknown): v is MobileTemplateId => MOBILE_TEMPLATES.some((t) => t.id === v);

type Layout = [MobileCardKind, 1 | 2 | 3 | 4][];
const LAYOUTS: Record<MobileTemplateId, Layout> = {
  blank: [],
  overview: [["people", 2], ["weather", 2], ["rooms", 2], ["scenes", 2], ["lights", 2], ["climate", 2], ["table", 4]],
  lights: [["scenes", 2], ["lights", 2], ["rooms", 2]],
  rooms: [["rooms", 2], ["lights", 2], ["climate", 2], ["covers", 2]],
  climate: [["climate", 2], ["weather", 2], ["sensors", 2]],
  "sensors-table": [["weather", 2], ["table", 4]],
  security: [["cameras", 2], ["people", 2], ["sensors", 2], ["covers", 2]],
};

export type TemplateRoom = { id: string; name: string };

/** The starting name, icon, columns and cards of a template. `rooms`: the linked plan's rooms (the Rooms card lists them by id; none = it follows Home Assistant's areas). */
export function buildTemplate(id: MobileTemplateId, rooms: readonly TemplateRoom[] = []): Pick<MobileDashboard, "name" | "icon" | "columns" | "cards" | "view"> {
  const meta = MOBILE_TEMPLATES.find((t) => t.id === id) ?? MOBILE_TEMPLATES[0];
  const roomIds = rooms.map((r) => r.id).slice(0, MAX_ROOMS);
  const cards: MobileCard[] = LAYOUTS[id].map(([kind, size]) => ({ id: newCardId(), kind, size, ...(kind === "rooms" && roomIds.length ? { roomIds } : {}) }));
  return { name: meta.name, icon: "house", columns: 2, cards: cleanMobileCards(cards), view: id === "sensors-table" ? "table" : id === "overview" ? "both" : "cards" };
}
