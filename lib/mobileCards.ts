import type { MobileCard, MobileCardKind } from "./mobile.ts";

/**
 * The card kinds a mobile dashboard can hold (docs/mobile.md). One table feeds the viewer (what to draw), the configurator (what to ask) and the server's
 * sanitiser (what to keep), so a new kind or option is one entry here. Pure: no React, no Home Assistant.
 */

export type CardSize = 1 | 2 | 3 | 4;

/** What the configurator asks for: entities (picker filtered by `domains`), rooms, `links` (shortcut targets, see `parseShortcut`), or nothing. */
export type CardNeeds = "entities" | "room" | "links" | "none";

export type CardOption =
  | { key: string; label: string; type: "toggle"; default: boolean }
  | { key: string; label: string; type: "select"; choices: { value: string; label: string }[]; default: string }
  | { key: string; label: string; type: "number"; min: number; max: number; default: number }
  | { key: string; label: string; type: "text"; max: number; default: string };

export type CardSpec = {
  kind: MobileCardKind;
  /** plain words for the type picker */
  label: string;
  hint: string;
  /** a Phosphor icon in kebab-case (`lightbulb` = LightbulbIcon): the UI maps it, this module stays free of React */
  icon: string;
  defaultTitle: string;
  defaultSize: CardSize;
  sizes: CardSize[];
  needs: CardNeeds;
  /** entity domains the picker offers; absent = any entity */
  domains?: string[];
  /** with nothing picked, what the card shows instead ("all your lights"); null = nothing picked is an empty card */
  emptyMeans: string | null;
  options: CardOption[];
};

const S124: CardSize[] = [1, 2, 4];
const S1234: CardSize[] = [1, 2, 3, 4];

const layout: CardOption = { key: "layout", label: "Show as", type: "select", choices: [{ value: "tiles", label: "Tiles" }, { value: "list", label: "List" }], default: "tiles" };

export const MOBILE_CARDS: Record<MobileCardKind, CardSpec> = {
  rooms: { kind: "rooms", label: "Rooms", hint: "One tile per room with its temperature and how many lights are on.", icon: "squares-four", defaultTitle: "Rooms", defaultSize: 2, sizes: S124, needs: "room", emptyMeans: "all your rooms", options: [{ key: "allLights", label: "Show an 'all lights' switch", type: "toggle", default: true }] },
  lights: { kind: "lights", label: "Lights", hint: "Switch lights on and off and dim them.", icon: "lightbulb", defaultTitle: "Lights", defaultSize: 2, sizes: S1234, needs: "entities", domains: ["light"], emptyMeans: "all your lights", options: [{ key: "slider", label: "Brightness slider", type: "toggle", default: true }, layout] },
  climate: { kind: "climate", label: "Climate", hint: "See the temperature and change the target.", icon: "thermometer", defaultTitle: "Climate", defaultSize: 2, sizes: S124, needs: "entities", domains: ["climate"], emptyMeans: "all your thermostats", options: [] },
  covers: { kind: "covers", label: "Blinds and doors", hint: "Open, close or stop blinds, curtains and garage doors.", icon: "blinds", defaultTitle: "Blinds", defaultSize: 2, sizes: S124, needs: "entities", domains: ["cover"], emptyMeans: "everything that opens and closes", options: [] },
  scenes: { kind: "scenes", label: "Scenes", hint: "One tap to run a scene, including the ones you made in Doshy.", icon: "sparkle", defaultTitle: "Scenes", defaultSize: 2, sizes: S1234, needs: "entities", domains: ["scene", "script"], emptyMeans: "all your scenes", options: [{ key: "doshyScenes", label: "Include scenes made in Doshy", type: "toggle", default: true }] },
  people: { kind: "people", label: "People", hint: "Who is home and who is away.", icon: "users", defaultTitle: "People", defaultSize: 2, sizes: S124, needs: "entities", domains: ["person"], emptyMeans: "everyone", options: [] },
  cameras: { kind: "cameras", label: "Cameras", hint: "A live picture from each camera.", icon: "camera", defaultTitle: "Cameras", defaultSize: 2, sizes: S1234, needs: "entities", domains: ["camera"], emptyMeans: "all your cameras", options: [{ key: "refresh", label: "Refresh every (seconds)", type: "number", min: 10, max: 300, default: 30 }] },
  media: { kind: "media", label: "Media", hint: "What is playing, with play, pause and volume.", icon: "music-notes", defaultTitle: "Media", defaultSize: 2, sizes: S124, needs: "entities", domains: ["media_player"], emptyMeans: "all your players", options: [{ key: "volume", label: "Volume slider", type: "toggle", default: true }] },
  sensors: { kind: "sensors", label: "Sensors", hint: "Readings such as temperature, humidity or a door that is open.", icon: "gauge", defaultTitle: "Sensors", defaultSize: 2, sizes: S1234, needs: "entities", domains: ["sensor", "binary_sensor"], emptyMeans: null, options: [{ key: "trend", label: "Small trend line", type: "toggle", default: true }] },
  energy: { kind: "energy", label: "Energy", hint: "How much power the house uses now and today.", icon: "lightning", defaultTitle: "Energy", defaultSize: 2, sizes: S124, needs: "none", emptyMeans: null, options: [{ key: "today", label: "Show today's total", type: "toggle", default: true }] },
  weather: { kind: "weather", label: "Weather", hint: "Today's weather from Home Assistant.", icon: "cloud-sun", defaultTitle: "Weather", defaultSize: 2, sizes: S124, needs: "entities", domains: ["weather"], emptyMeans: "the first weather source", options: [{ key: "forecast", label: "Forecast", type: "select", choices: [{ value: "none", label: "None" }, { value: "daily", label: "Daily" }, { value: "hourly", label: "Hourly" }, { value: "both", label: "Daily and hourly" }], default: "daily" }, { key: "days", label: "Days to show", type: "number", min: 3, max: 7, default: 5 }, { key: "detail", label: "Wind, humidity, pressure and UV", type: "toggle", default: true }] },
  entities: { kind: "entities", label: "Anything", hint: "Pick any devices; each tile does the right thing for what it is.", icon: "toggle-left", defaultTitle: "Devices", defaultSize: 2, sizes: S1234, needs: "entities", emptyMeans: null, options: [layout] },
  table: { kind: "table", label: "Table", hint: "Devices as a sortable table: name, state, room and when it last changed.", icon: "table", defaultTitle: "Table", defaultSize: 4, sizes: S124, needs: "entities", emptyMeans: "all your sensors", options: [{ key: "colState", label: "State column", type: "toggle", default: true }, { key: "colRoom", label: "Room column", type: "toggle", default: true }, { key: "colChanged", label: "Last changed column", type: "toggle", default: false }, { key: "valueOnly", label: "Values only (no unit words)", type: "toggle", default: false }, { key: "sort", label: "Sort by", type: "select", choices: [{ value: "name", label: "Name" }, { value: "state", label: "State" }, { value: "room", label: "Room" }, { value: "changed", label: "Last changed" }], default: "name" }, { key: "density", label: "Rows", type: "select", choices: [{ value: "comfortable", label: "Comfortable" }, { value: "compact", label: "Compact" }], default: "comfortable" }] },
  shortcuts: { kind: "shortcuts", label: "Shortcuts", hint: "Buttons that open your 3D home, a room, the map or another mobile dashboard.", icon: "arrow-square-out", defaultTitle: "Go to", defaultSize: 2, sizes: S124, needs: "links", emptyMeans: null, options: [] },
  note: { kind: "note", label: "Note", hint: "A line or two of text, such as the Wi-Fi password or a reminder.", icon: "note", defaultTitle: "Note", defaultSize: 2, sizes: S1234, needs: "none", emptyMeans: null, options: [{ key: "text", label: "Text", type: "text", max: 500, default: "" }, { key: "tone", label: "Look", type: "select", choices: [{ value: "plain", label: "Plain" }, { value: "info", label: "Highlighted" }, { value: "warning", label: "Warning" }], default: "plain" }] },
};

export const MOBILE_KINDS = Object.keys(MOBILE_CARDS) as MobileCardKind[];

export const isMobileKind = (v: unknown): v is MobileCardKind => typeof v === "string" && Object.hasOwn(MOBILE_CARDS, v);

/** The value of a kind option: what the card says, else the registry default. Unknown keys give undefined. */
export function cardOption(card: Pick<MobileCard, "kind" | "options">, key: string): string | number | boolean | undefined {
  const spec = MOBILE_CARDS[card.kind].options.find((o) => o.key === key);
  if (!spec) return undefined;
  const v = card.options?.[key];
  return v !== undefined && typeof v === typeof spec.default ? v : spec.default;
}

/** A shortcut target (stored in a Shortcuts card's `roomIds`): `home` (the 3D home), `map`, `room:<id>`, `mobile:<id>`. Anything else is null. */
export type Shortcut = { to: "home" } | { to: "map" } | { to: "room"; id: string } | { to: "mobile"; id: number };
export function parseShortcut(token: string): Shortcut | null {
  if (token === "home" || token === "map") return { to: token };
  const m = /^(room|mobile):(.+)$/.exec(token);
  if (!m) return null;
  if (m[1] === "mobile") return /^[1-9]\d{0,9}$/.test(m[2]) ? { to: "mobile", id: Number(m[2]) } : null;
  return { to: "room", id: m[2] };
}
