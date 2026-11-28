import { isRecord } from "./guards.ts";
import { MOBILE_CARDS, isMobileKind, type CardOption } from "./mobileCards.ts";
import { ICON_RE, MAX_NAME } from "./planIdentity.ts";

/**
 * Mobile dashboards: a phone-first grid of cards with live Home Assistant states, no 3D (docs/mobile.md). This module is the one definition of what a saved
 * dashboard may hold: the server, the viewer and the configurator all pass what they read or send through the cleaners here, so an old or hand-edited
 * row can never break a screen. Pure; the node test runner loads it directly.
 */

export type MobileCardKind = "rooms" | "lights" | "climate" | "covers" | "scenes" | "people" | "cameras" | "media" | "sensors" | "energy" | "weather" | "entities" | "table" | "shortcuts" | "note";
export type MobileOption = string | number | boolean;

export type MobileCard = {
  id: string;
  kind: MobileCardKind;
  title?: string;
  /** columns spanned; the viewer clips it to the dashboard's columns (`cardSpan`) */
  size: 1 | 2 | 3 | 4;
  entities?: string[];
  /** room ids (the plan's rooms or Home Assistant area ids); for a Shortcuts card the link tokens (`parseShortcut`) */
  roomIds?: string[];
  options?: Record<string, MobileOption>;
};

export const MOBILE_ACCENTS = ["", "cyan", "green", "amber", "orange", "pink", "violet"] as const;
export type MobileAccent = (typeof MOBILE_ACCENTS)[number];
export type MobileDensity = "comfortable" | "compact";
/** What the viewer offers: the card grid, one flat sortable table of every entity on it, or a switch between the two. */
export type MobileView = "cards" | "table" | "both";

export type MobileDashboard = {
  id: number;
  name: string;
  /** an id of the plan icon set (components/ui/planUi PLAN_ICONS) */
  icon: string;
  columns: 1 | 2 | 3 | 4;
  /** the plan whose rooms and scenes the cards may use; null = Home Assistant areas only */
  planId: number | null;
  /** a connection id (lib/db/connections.ts); null = the main home */
  haConnection: string | null;
  /** '' = the theme's own accent */
  accent: MobileAccent;
  density: MobileDensity;
  view: MobileView;
  cards: MobileCard[];
  rev: number;
  sort: number;
  createdAt: number;
  updatedAt: number;
};

export type MobileSummary = Pick<MobileDashboard, "id" | "name" | "icon" | "sort" | "rev" | "updatedAt"> & { cards: number };

export const MAX_CARDS = 40;
export const MAX_ENTITIES = 60;
export const MAX_ROOMS = 60;
export const MAX_TITLE = 60;
/** the most mobile dashboards one install keeps */
export const MAX_MOBILE = 24;
export { MAX_NAME };
export const DEFAULT_ICON = "house";
export const DEFAULT_COLUMNS = 2;

const ENTITY_RE = /^[a-z0-9_]+\.[a-z0-9_]+$/;
const ROOM_RE = /^[\w.:-]{1,64}$/;
const CARD_ID_RE = /^[a-z0-9_-]{1,24}$/;

/** Plain one-line text: no control characters or markup brackets, bounded. */
const line = (raw: unknown, max: number): string =>
  typeof raw === "string" ? raw.replace(/[\u0000-\u001f\u007f<>`"\\]/g, " ").replace(/\s+/g, " ").trim().slice(0, max).trim() : "";

export const cleanMobileName = (raw: unknown): string => line(raw, MAX_NAME);
export const cleanMobileIcon = (raw: unknown): string => (typeof raw === "string" && ICON_RE.test(raw) ? raw : DEFAULT_ICON);
export const cleanColumns = (raw: unknown): 1 | 2 | 3 | 4 => (raw === 1 || raw === 2 || raw === 3 || raw === 4 ? raw : DEFAULT_COLUMNS);
export const cleanAccent = (raw: unknown): MobileAccent => (MOBILE_ACCENTS.find((a) => a === raw) ?? "");
export const cleanView = (raw: unknown): MobileView => (raw === "table" || raw === "both" ? raw : "cards");
export const cleanDensity = (raw: unknown): MobileDensity => (raw === "compact" ? "compact" : "comfortable");

/** A fresh card id (random: ids only need to be unique inside one dashboard, `uniqueCardId` guards the rare clash). */
export const newCardId = (): string => `c${Math.random().toString(36).slice(2, 10)}`;

function stringList(raw: unknown, ok: (s: string) => boolean, max: number): string[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const out = [...new Set(raw.filter((s): s is string => typeof s === "string" && ok(s)))].slice(0, max);
  return out.length ? out : undefined;
}

function cleanOption(spec: CardOption, v: unknown): MobileOption | undefined {
  switch (spec.type) {
    case "toggle":
      return typeof v === "boolean" ? v : undefined;
    case "select":
      return typeof v === "string" && spec.choices.some((c) => c.value === v) ? v : undefined;
    case "number":
      return typeof v === "number" && Number.isFinite(v) ? Math.min(spec.max, Math.max(spec.min, Math.round(v))) : undefined;
    case "text":
      return typeof v === "string" ? v.replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, " ").slice(0, spec.max) : undefined;
  }
}

/** Only the options the kind knows, with valid values; a value equal to its default is not stored. */
function cleanOptions(kind: MobileCardKind, raw: unknown): Record<string, MobileOption> | undefined {
  if (!isRecord(raw)) return undefined;
  const out: Record<string, MobileOption> = {};
  for (const spec of MOBILE_CARDS[kind].options) {
    const v = Object.hasOwn(raw, spec.key) ? cleanOption(spec, raw[spec.key]) : undefined;
    if (v !== undefined && v !== spec.default) out[spec.key] = v;
  }
  return Object.keys(out).length ? out : undefined;
}

/** One card from anything, or null when it is not a card of a known kind. A missing or clashing id is made up by the caller (`cleanMobileCards`). */
export function cleanMobileCard(raw: unknown): MobileCard | null {
  if (!isRecord(raw) || !isMobileKind(raw.kind)) return null;
  const spec = MOBILE_CARDS[raw.kind];
  const size = spec.sizes.find((s) => s === raw.size) ?? spec.defaultSize;
  const title = line(raw.title, MAX_TITLE);
  const entities = spec.needs === "entities" ? stringList(raw.entities, (s) => s.length <= 255 && ENTITY_RE.test(s), MAX_ENTITIES) : undefined;
  const roomIds = spec.needs === "room" || spec.needs === "links" ? stringList(raw.roomIds, (s) => ROOM_RE.test(s), MAX_ROOMS) : undefined;
  const options = cleanOptions(raw.kind, raw.options);
  return {
    id: typeof raw.id === "string" && CARD_ID_RE.test(raw.id) ? raw.id : "",
    kind: raw.kind,
    ...(title ? { title } : {}),
    size,
    ...(entities ? { entities } : {}),
    ...(roomIds ? { roomIds } : {}),
    ...(options ? { options } : {}),
  };
}

/** The cards of a dashboard from anything: unknown kinds dropped, at most MAX_CARDS, every card with its own id. */
export function cleanMobileCards(raw: unknown): MobileCard[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: MobileCard[] = [];
  for (const r of raw) {
    const card = cleanMobileCard(r);
    if (!card) continue;
    let id = card.id;
    while (!id || seen.has(id)) id = newCardId();
    seen.add(id);
    out.push({ ...card, id });
    if (out.length >= MAX_CARDS) break;
  }
  return out;
}

/** What goes in the `config` column next to the plain columns: everything that is not worth its own column. */
export type MobileConfig = Pick<MobileDashboard, "cards" | "accent" | "density" | "view">;
export const cleanMobileConfig = (raw: unknown): MobileConfig => {
  const r = isRecord(raw) ? raw : {};
  return { cards: cleanMobileCards(r.cards), accent: cleanAccent(r.accent), density: cleanDensity(r.density), view: cleanView(r.view) };
};

const id = (v: unknown): number | null => (typeof v === "number" && Number.isSafeInteger(v) && v > 0 ? v : null);
const stamp = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0);

/** Any value to a valid dashboard (a saved row, a request body, a pasted file): bad parts take their defaults, so the result can always be drawn. */
export function cleanMobileDashboard(raw: unknown): MobileDashboard {
  const r = isRecord(raw) ? raw : {};
  const config = cleanMobileConfig(r.config !== undefined && isRecord(r.config) ? r.config : r);
  return {
    id: id(r.id) ?? 0,
    name: cleanMobileName(r.name) || "Mobile",
    icon: cleanMobileIcon(r.icon),
    columns: cleanColumns(r.columns),
    planId: id(r.planId),
    haConnection: typeof r.haConnection === "string" && r.haConnection ? r.haConnection.slice(0, 64) : null,
    ...config,
    rev: stamp(r.rev),
    sort: stamp(r.sort),
    createdAt: stamp(r.createdAt),
    updatedAt: stamp(r.updatedAt),
  };
}

/** A new card of a kind, as the configurator adds it: registry size and title, no choices yet, a fresh id. */
export function newCard(kind: MobileCardKind): MobileCard {
  const spec = MOBILE_CARDS[kind];
  return { id: newCardId(), kind, title: spec.defaultTitle, size: spec.defaultSize };
}

/** The cards with the one at `from` moved to `to` (both clipped into range). The same array when nothing moves. */
export function moveCard<T>(cards: readonly T[], from: number, to: number): T[] {
  const end = Math.min(Math.max(to, 0), cards.length - 1);
  if (from < 0 || from >= cards.length || from === end) return cards as T[];
  const next = [...cards];
  next.splice(end, 0, ...next.splice(from, 1));
  return next;
}

/** How many grid columns a card takes on a dashboard with `columns` columns. */
export const cardSpan = (card: Pick<MobileCard, "size">, columns: number): number => Math.max(1, Math.min(card.size, columns));

/** The name to show for a card: its own title, else its kind's. */
export const cardTitle = (card: Pick<MobileCard, "kind" | "title">): string => card.title || MOBILE_CARDS[card.kind].defaultTitle;
