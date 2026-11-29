import { isRecord } from '@/core/utils/guards.utils';
import { MOBILE_CARDS, isMobileKind, type CardOption } from './mobile-cards.utils';
import { ICON_RE, MAX_NAME } from '@/features/plans/domain/plan-identity.utils';
import { cleanCardLook, cleanLook, type CardLook, type MobileLook } from './mobile-look.model';

/**
 * Mobile dashboards: a phone-first grid of cards with live Home Assistant states, no 3D (docs/mobile.md). This module is the one definition of what a saved
 * dashboard may hold: the server, the viewer and the configurator all pass what they read or send through the cleaners here, so an old or hand-edited
 * row can never break a screen. Pure.
 */

export type MobileCardKind =
  | 'rooms'
  | 'lights'
  | 'climate'
  | 'covers'
  | 'scenes'
  | 'people'
  | 'cameras'
  | 'media'
  | 'sensors'
  | 'energy'
  | 'weather'
  | 'entities'
  | 'table'
  | 'shortcuts'
  | 'note'
  | 'graph'
  | 'gauge'
  | 'stat'
  | 'energyflow'
  | 'presence'
  | 'clock'
  | 'quick'
  | 'ticker'
  | 'floorplan'
  | 'embed';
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
  /** this card's inner padding in px (0..MAX_CARD_PAD); absent = the dashboard style's `cardPad` */
  pad?: number;
  /** this card's own accent; absent = the dashboard's */
  accent?: Exclude<MobileAccent, ''>;
  /** this card's own look: card style, tint, accent, glow, radius over the dashboard's look */
  look?: CardLook;
};

/** One tab of a dashboard: its own list of cards. `embed` cards show a tab (or all tabs) of another dashboard. */
export type MobileTab = {
  id: string;
  name: string;
  /** a plan icon id */ icon: string;
  cards: MobileCard[];
  embedId?: never;
};
/** What the viewer does with several tabs: one at a time with a tab bar, or (wide screens) up to three side by side. */
export type MobileLayout = 'tabs' | 'split';
/** The most motion a person allows; the viewer still lowers it for the quality tier and reduced-motion (never raises). */
export type MobileMotion = 'full' | 'calm' | 'off';
/** The look: all px except glow. `glass` = frosted cards; `glow` = soft accent light around cards, 0 off. */
export type MobileStyle = {
  padding: number;
  gap: number;
  radius: number;
  cardPad: number;
  glass: boolean;
  glow: 0 | 1 | 2;
};

export const MOBILE_ACCENTS = ['', 'cyan', 'green', 'amber', 'orange', 'pink', 'violet'] as const;
export type MobileAccent = (typeof MOBILE_ACCENTS)[number];
export type MobileDensity = 'comfortable' | 'compact';
/** What the viewer offers: the card grid, one flat sortable table of every entity on it, or a switch between the two. */
export type MobileView = 'cards' | 'table' | 'both';

export type MobileDashboard = {
  id: number;
  name: string;
  /** an id of the plan icon set (src/features/plans/presentation/plan-glyph PLAN_ICONS) */
  icon: string;
  columns: 1 | 2 | 3 | 4;
  /** the plan whose rooms and scenes the cards may use; null = Home Assistant areas only */
  planId: number | null;
  /** a connection id (src/core/services/home-assistant/ha-connections.utils.ts); null = the main home */
  haConnection: string | null;
  /** '' = the theme's own accent */
  accent: MobileAccent;
  density: MobileDensity;
  view: MobileView;
  /** 1..MAX_TABS; read every card with `allCards(d)` */
  tabs: MobileTab[];
  layout: MobileLayout;
  style: MobileStyle;
  motion: MobileMotion;
  /** colours, background, card style, type...: a preset plus the person's changes (mobile-look.model.ts); absent = the default preset */
  look?: MobileLook;
  rev: number;
  sort: number;
  createdAt: number;
  updatedAt: number;
};

export type MobileSummary = Pick<
  MobileDashboard,
  'id' | 'name' | 'icon' | 'sort' | 'rev' | 'updatedAt'
> & { cards: number };

/** cards in ONE tab */
export const MAX_CARDS = 40;
/** cards in a whole dashboard (all tabs) */
export const MAX_TOTAL_CARDS = 120;
export const MAX_TABS = 12;
export const MAX_TAB_NAME = 24;
export const MAX_CARD_PAD = 28;
/** an embed card may sit at most this deep (dashboard -> embedded -> embedded) */
export const MAX_EMBED_DEPTH = 2;
export const MAX_ENTITIES = 60;
export const MAX_ROOMS = 60;
export const MAX_TITLE = 60;
/** the most mobile dashboards one install keeps */
export const MAX_MOBILE = 24;
export { MAX_NAME };
export const DEFAULT_ICON = 'house';
export const DEFAULT_COLUMNS = 2;

const ENTITY_RE = /^[a-z0-9_]+\.[a-z0-9_]+$/;
const ROOM_RE = /^[\w.:-]{1,64}$/;
const CARD_ID_RE = /^[a-z0-9_-]{1,24}$/;

/** Plain one-line text: no control characters or markup brackets, bounded. */
const line = (raw: unknown, max: number): string =>
  typeof raw === 'string'
    ? raw
        .replace(/[\u0000-\u001f\u007f<>`"\\]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, max)
        .trim()
    : '';

export const cleanMobileName = (raw: unknown): string => line(raw, MAX_NAME);
export const cleanMobileIcon = (raw: unknown): string =>
  typeof raw === 'string' && ICON_RE.test(raw) ? raw : DEFAULT_ICON;
export const cleanColumns = (raw: unknown): 1 | 2 | 3 | 4 =>
  raw === 1 || raw === 2 || raw === 3 || raw === 4 ? raw : DEFAULT_COLUMNS;
export const cleanAccent = (raw: unknown): MobileAccent =>
  MOBILE_ACCENTS.find((a) => a === raw) ?? '';
export const cleanView = (raw: unknown): MobileView =>
  raw === 'table' || raw === 'both' ? raw : 'cards';
export const cleanDensity = (raw: unknown): MobileDensity =>
  raw === 'compact' ? 'compact' : 'comfortable';

/** A fresh card id (random: ids only need to be unique inside one dashboard, `uniqueCardId` guards the rare clash). */
export const newCardId = (): string => `c${Math.random().toString(36).slice(2, 10)}`;

function stringList(raw: unknown, ok: (s: string) => boolean, max: number): string[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const out = [...new Set(raw.filter((s): s is string => typeof s === 'string' && ok(s)))].slice(
    0,
    max,
  );
  return out.length ? out : undefined;
}

function cleanOption(spec: CardOption, v: unknown): MobileOption | undefined {
  switch (spec.type) {
    case 'toggle':
      return typeof v === 'boolean' ? v : undefined;
    case 'select':
      return typeof v === 'string' && spec.choices.some((c) => c.value === v) ? v : undefined;
    case 'number':
      return typeof v === 'number' && Number.isFinite(v)
        ? Math.min(spec.max, Math.max(spec.min, Math.round(v)))
        : undefined;
    case 'text':
      return typeof v === 'string'
        ? v.replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, ' ').slice(0, spec.max)
        : undefined;
  }
}

/** Only the options the kind knows, with valid values; a value equal to its default is not stored. */
function cleanOptions(
  kind: MobileCardKind,
  raw: unknown,
): Record<string, MobileOption> | undefined {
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
  const entities =
    spec.needs === 'entities'
      ? stringList(
          raw.entities,
          (s) => s.length <= 255 && ENTITY_RE.test(s),
          spec.maxEntities ?? MAX_ENTITIES,
        )
      : undefined;
  const roomIds =
    spec.needs === 'room' || spec.needs === 'links'
      ? stringList(raw.roomIds, (s) => ROOM_RE.test(s), MAX_ROOMS)
      : undefined;
  const options = cleanOptions(raw.kind, raw.options);
  const pad =
    typeof raw.pad === 'number' && Number.isFinite(raw.pad)
      ? clamp(raw.pad, 0, MAX_CARD_PAD)
      : undefined;
  const accent = cleanAccent(raw.accent);
  const look = cleanCardLook(raw.look);
  return {
    id: typeof raw.id === 'string' && CARD_ID_RE.test(raw.id) ? raw.id : '',
    kind: raw.kind,
    ...(title ? { title } : {}),
    size,
    ...(entities ? { entities } : {}),
    ...(roomIds ? { roomIds } : {}),
    ...(options ? { options } : {}),
    ...(pad !== undefined ? { pad } : {}),
    ...(accent ? { accent } : {}),
    ...(look ? { look } : {}),
  };
}

/** The cards of a list from anything: unknown kinds dropped, at most `max`, every card with an id not in `seen` (shared by all tabs, so ids are unique per dashboard). */
export function cleanMobileCards(
  raw: unknown,
  seen: Set<string> = new Set(),
  max = MAX_CARDS,
): MobileCard[] {
  if (!Array.isArray(raw)) return [];
  const out: MobileCard[] = [];
  for (const r of raw) {
    if (out.length >= max) break;
    const card = cleanMobileCard(r);
    if (!card) continue;
    let id = card.id;
    while (!id || seen.has(id)) id = newCardId();
    seen.add(id);
    out.push({ ...card, id });
  }
  return out;
}

export const newTabId = (): string => `t${Math.random().toString(36).slice(2, 10)}`;
export const cleanTabName = (raw: unknown): string => line(raw, MAX_TAB_NAME);

/** The tabs from anything: at most MAX_TABS and MAX_TOTAL_CARDS cards, unique ids. Empty result = nothing usable (the caller adds the default tab). */
export function cleanMobileTabs(raw: unknown, fallbackName = 'Home'): MobileTab[] {
  if (!Array.isArray(raw)) return [];
  const cardIds = new Set<string>();
  const tabIds = new Set<string>();
  const out: MobileTab[] = [];
  let room = MAX_TOTAL_CARDS;
  for (const r of raw) {
    if (out.length >= MAX_TABS) break;
    if (!isRecord(r)) continue;
    let id = typeof r.id === 'string' && CARD_ID_RE.test(r.id) ? r.id : '';
    while (!id || tabIds.has(id)) id = newTabId();
    tabIds.add(id);
    const cards = cleanMobileCards(r.cards, cardIds, Math.min(MAX_CARDS, room));
    room -= cards.length;
    out.push({
      id,
      name: cleanTabName(r.name) || (out.length ? `Tab ${out.length + 1}` : fallbackName),
      icon: cleanMobileIcon(r.icon),
      cards,
    });
  }
  return out;
}

const clamp = (v: number, lo: number, hi: number): number =>
  Math.min(hi, Math.max(lo, Math.round(v)));
const num = (v: unknown, lo: number, hi: number, dflt: number): number =>
  typeof v === 'number' && Number.isFinite(v) ? clamp(v, lo, hi) : dflt;

export const STYLE_LIMITS = { padding: 40, gap: 28, radius: 32, cardPad: MAX_CARD_PAD } as const;
/** What every dashboard looked like before there was a style (docs/mobile.md): a new dashboard starts here too. */
export const DEFAULT_STYLE: MobileStyle = {
  padding: 12,
  gap: 10,
  radius: 16,
  cardPad: 12,
  glass: false,
  glow: 0,
};

export function cleanMobileStyle(raw: unknown): MobileStyle {
  const r = isRecord(raw) ? raw : {};
  const d = DEFAULT_STYLE;
  return {
    padding: num(r.padding, 0, STYLE_LIMITS.padding, d.padding),
    gap: num(r.gap, 0, STYLE_LIMITS.gap, d.gap),
    radius: num(r.radius, 0, STYLE_LIMITS.radius, d.radius),
    cardPad: num(r.cardPad, 0, STYLE_LIMITS.cardPad, d.cardPad),
    glass: r.glass === true,
    glow: r.glow === 1 || r.glow === 2 ? r.glow : 0,
  };
}

export const cleanLayout = (raw: unknown): MobileLayout => (raw === 'split' ? 'split' : 'tabs');
export const cleanMotion = (raw: unknown): MobileMotion =>
  raw === 'calm' || raw === 'off' ? raw : 'full';

/** What goes in the `config` column next to the plain columns: everything that is not worth its own column. */
export type MobileConfig = Pick<
  MobileDashboard,
  'tabs' | 'layout' | 'style' | 'motion' | 'accent' | 'density' | 'view' | 'look'
>;

/**
 * Config from anything. An old dashboard has `cards` and no `tabs`: it becomes one tab named `fallback.name` (the dashboard's name). Nothing usable at all gives one empty tab.
 */
export const cleanMobileConfig = (
  raw: unknown,
  fallback: { name: string; icon: string } = { name: 'Home', icon: DEFAULT_ICON },
): MobileConfig => {
  const r = isRecord(raw) ? raw : {};
  const look = cleanLook(r.look);
  const name = cleanTabName(fallback.name) || 'Home';
  let tabs = cleanMobileTabs(r.tabs, name);
  if (!tabs.length)
    tabs = [
      { id: 'main', name, icon: cleanMobileIcon(fallback.icon), cards: cleanMobileCards(r.cards) },
    ];
  return {
    tabs,
    layout: cleanLayout(r.layout),
    style: cleanMobileStyle(r.style),
    motion: cleanMotion(r.motion),
    accent: cleanAccent(r.accent),
    density: cleanDensity(r.density),
    view: cleanView(r.view),
    ...(look ? { look } : {}),
  };
};

const id = (v: unknown): number | null =>
  typeof v === 'number' && Number.isSafeInteger(v) && v > 0 ? v : null;
const stamp = (v: unknown): number =>
  typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0;

/** Any value to a valid dashboard (a saved row, a request body, a pasted file): bad parts take their defaults, so the result can always be drawn. */
export function cleanMobileDashboard(raw: unknown): MobileDashboard {
  const r = isRecord(raw) ? raw : {};
  const name = cleanMobileName(r.name) || 'Mobile';
  const icon = cleanMobileIcon(r.icon);
  const config = cleanMobileConfig(r.config !== undefined && isRecord(r.config) ? r.config : r, {
    name,
    icon,
  });
  return {
    id: id(r.id) ?? 0,
    name,
    icon,
    columns: cleanColumns(r.columns),
    planId: id(r.planId),
    haConnection:
      typeof r.haConnection === 'string' && r.haConnection ? r.haConnection.slice(0, 64) : null,
    ...config,
    rev: stamp(r.rev),
    sort: stamp(r.sort),
    createdAt: stamp(r.createdAt),
    updatedAt: stamp(r.updatedAt),
  };
}

// ---- reading --------------------------------------------------------------------------------------------------------------------------

export const cardsOf = (tab: Pick<MobileTab, 'cards'>): MobileCard[] => tab.cards;
/** Every card of every tab in order: what counts cards, finds entities and summaries read. */
export const allCards = (d: { tabs: readonly Pick<MobileTab, 'cards'>[] }): MobileCard[] =>
  d.tabs.flatMap((t) => t.cards);

/** The style as CSS custom properties for the viewer root (the existing `--mv-gap` / `--mv-pad` = card padding keep their meaning). `--mv-page` is the page padding. */
export const cssVarsOf = (s: MobileStyle): Record<string, string> => ({
  '--mv-page': `${s.padding}px`,
  '--mv-gap': `${s.gap}px`,
  '--mv-radius': `${s.radius}px`,
  '--mv-pad': `${s.cardPad}px`,
  '--mv-glass': s.glass ? '1' : '0',
  '--mv-glow': String(s.glow),
});
/** The per-card override: only `--mv-pad` when the card sets its own padding. */
export const cardCssVars = (card: Pick<MobileCard, 'pad'>): Record<string, string> =>
  card.pad === undefined ? {} : { '--mv-pad': `${card.pad}px` };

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
export const cardSpan = (card: Pick<MobileCard, 'size'>, columns: number): number =>
  Math.max(1, Math.min(card.size, columns));

/** The name to show for a card: its own title, else its kind's. */
export const cardTitle = (card: Pick<MobileCard, 'kind' | 'title'>): string =>
  card.title || MOBILE_CARDS[card.kind].defaultTitle;
