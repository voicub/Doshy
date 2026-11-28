import {
  DEFAULT_STYLE,
  MAX_CARDS,
  MAX_EMBED_DEPTH,
  MAX_TABS,
  MAX_TOTAL_CARDS,
  allCards,
  cleanMobileCards,
  cleanMobileIcon,
  cleanTabName,
  moveCard,
  newCardId,
  newTabId,
  type MobileCard,
  type MobileStyle,
  type MobileTab,
} from './mobile-dashboard.model';

/**
 * Pure edits of a dashboard's tabs, its style presets and the embed guards (docs/mobile.md). Every function returns new arrays (the same one when nothing changes), so
 * the store can hand the result straight to `edit({ tabs })` and undo works on whole snapshots.
 */

/** The icons a tab may wear (Phosphor, kebab-case; the UI maps them, an unknown one shows `squares-four`). */
export const TAB_ICONS = [
  'house',
  'squares-four',
  'lightbulb',
  'lightning',
  'users-three',
  'thermometer',
  'chart-line',
  'gauge',
  'camera',
  'shield-check',
  'sun',
  'moon',
  'music-notes',
  'car',
  'tree',
  'drop',
  'fan',
  'bed',
  'couch',
  'cooking-pot',
  'wifi-high',
  'bell',
  'star',
  'heart',
] as const;

// ---- tabs -------------------------------------------------------------------------------------------------------------------------------

export const canAddTab = (tabs: readonly MobileTab[]): boolean => tabs.length < MAX_TABS;
export const canAddCard = (tabs: readonly MobileTab[], tabId: string): boolean =>
  (tabs.find((t) => t.id === tabId)?.cards.length ?? MAX_CARDS) < MAX_CARDS &&
  allCards({ tabs }).length < MAX_TOTAL_CARDS;

/** A new empty tab, named "Tab N" unless given. */
export const newTab = (
  tabs: readonly MobileTab[],
  name?: string,
  icon = 'squares-four',
): MobileTab => ({
  id: newTabId(),
  name: cleanTabName(name) || `Tab ${tabs.length + 1}`,
  icon: cleanMobileIcon(icon),
  cards: [],
});

/** Append a tab (refused at MAX_TABS: the same array comes back). */
export const addTab = (tabs: readonly MobileTab[], tab: MobileTab): MobileTab[] =>
  canAddTab(tabs) ? [...tabs, tab] : (tabs as MobileTab[]);

/** Remove a tab. The last tab can not go (a dashboard always has one). */
export const removeTab = (tabs: readonly MobileTab[], id: string): MobileTab[] =>
  tabs.length > 1 && tabs.some((t) => t.id === id)
    ? tabs.filter((t) => t.id !== id)
    : (tabs as MobileTab[]);

/** Change a tab's name and/or icon (a blank name is ignored). */
export function editTab(
  tabs: readonly MobileTab[],
  id: string,
  patch: { name?: string; icon?: string },
): MobileTab[] {
  const name = patch.name === undefined ? undefined : cleanTabName(patch.name);
  return tabs.map((t) =>
    t.id === id
      ? {
          ...t,
          ...(name ? { name } : {}),
          ...(patch.icon !== undefined ? { icon: cleanMobileIcon(patch.icon) } : {}),
        }
      : t,
  );
}

/** Move the tab at `from` to `to` (clipped). */
export const moveTab = (tabs: readonly MobileTab[], from: number, to: number): MobileTab[] =>
  moveCard(tabs, from, to);

/** A copy of a tab right after it ("<name> copy", new ids for the tab and every card). Refused (same array) at MAX_TABS or MAX_TOTAL_CARDS. */
export function duplicateTab(tabs: readonly MobileTab[], id: string): MobileTab[] {
  const i = tabs.findIndex((t) => t.id === id);
  const src = tabs[i];
  if (!src || !canAddTab(tabs) || allCards({ tabs }).length + src.cards.length > MAX_TOTAL_CARDS)
    return tabs as MobileTab[];
  const copy: MobileTab = {
    ...src,
    id: newTabId(),
    name: cleanTabName(`${src.name.slice(0, 18)} copy`),
    cards: src.cards.map((c) => ({ ...c, id: newCardId() })),
  };
  return [...tabs.slice(0, i + 1), copy, ...tabs.slice(i + 1)];
}

/** Replace one tab's cards. */
export const setTabCards = (
  tabs: readonly MobileTab[],
  id: string,
  cards: MobileCard[],
): MobileTab[] => tabs.map((t) => (t.id === id ? { ...t, cards } : t));

/** The tab holding a card, or undefined. */
export const tabOfCard = (tabs: readonly MobileTab[], cardId: string): MobileTab | undefined =>
  tabs.find((t) => t.cards.some((c) => c.id === cardId));

/** Move a card to another tab (at `index`, default the end). Same array when the card or tab is unknown, or the target tab is full. */
export function moveCardToTab(
  tabs: readonly MobileTab[],
  cardId: string,
  toTabId: string,
  index?: number,
): MobileTab[] {
  const from = tabOfCard(tabs, cardId);
  const to = tabs.find((t) => t.id === toTabId);
  const card = from?.cards.find((c) => c.id === cardId);
  if (!from || !to || !card) return tabs as MobileTab[];
  if (from.id === to.id)
    return index === undefined
      ? (tabs as MobileTab[])
      : setTabCards(tabs, to.id, moveCard(to.cards, to.cards.indexOf(card), index));
  if (to.cards.length >= MAX_CARDS) return tabs as MobileTab[];
  const at = Math.min(Math.max(index ?? to.cards.length, 0), to.cards.length);
  return tabs.map((t) =>
    t.id === from.id
      ? { ...t, cards: t.cards.filter((c) => c.id !== cardId) }
      : t.id === to.id
        ? { ...t, cards: [...to.cards.slice(0, at), card, ...to.cards.slice(at)] }
        : t,
  );
}

/** One card edited in place (by id, whatever tab it is in). */
export const editCard = (
  tabs: readonly MobileTab[],
  cardId: string,
  patch: Partial<MobileCard>,
): MobileTab[] =>
  tabs.map((t) =>
    t.cards.some((c) => c.id === cardId)
      ? {
          ...t,
          cards: cleanMobileCards(
            t.cards.map((c) => (c.id === cardId ? { ...c, ...patch, id: c.id } : c)),
          ),
        }
      : t,
  );

/** The tab to show for a remembered or deep-linked id: that tab if it exists, else the first. */
export const tabById = (tabs: readonly MobileTab[], id: string | null | undefined): MobileTab =>
  tabs.find((t) => t.id === id) ?? tabs[0];

// ---- style presets ----------------------------------------------------------------------------------------------------------------------

export type StylePreset = {
  id: 'airy' | 'balanced' | 'dense' | 'neon';
  label: string;
  hint: string;
  style: MobileStyle;
};
export const STYLE_PRESETS: StylePreset[] = [
  {
    id: 'airy',
    label: 'Airy',
    hint: 'Roomy, soft and frosted.',
    style: { padding: 20, gap: 16, radius: 24, cardPad: 18, glass: true, glow: 1 },
  },
  { id: 'balanced', label: 'Balanced', hint: 'The standard look.', style: DEFAULT_STYLE },
  {
    id: 'dense',
    label: 'Dense',
    hint: 'More on screen, small gaps.',
    style: { padding: 8, gap: 6, radius: 10, cardPad: 8, glass: false, glow: 0 },
  },
  {
    id: 'neon',
    label: 'Neon',
    hint: 'Frosted cards with a bright glow.',
    style: { padding: 14, gap: 12, radius: 20, cardPad: 14, glass: true, glow: 2 },
  },
];

/** The preset a style equals, or null for a custom mix. */
export const presetOf = (s: MobileStyle): StylePreset['id'] | null =>
  STYLE_PRESETS.find((p) => JSON.stringify(p.style) === JSON.stringify(s))?.id ?? null;

// ---- embed ------------------------------------------------------------------------------------------------------------------------------

/** The dashboard an Embed card points at (null = none picked yet) and its tab id ('' = every tab). */
export const embedOf = (
  card: Pick<MobileCard, 'kind' | 'options'>,
): { id: number; tab: string } | null => {
  const id = card.kind === 'embed' ? card.options?.dashboard : undefined;
  return typeof id === 'number' && id > 0
    ? { id, tab: typeof card.options?.tab === 'string' ? card.options.tab : '' }
    : null;
};

/** The ids of the dashboards a dashboard embeds (any tab). */
export const embedIdsOf = (d: { tabs: readonly Pick<MobileTab, 'cards'>[] }): number[] => [
  ...new Set(allCards(d).flatMap((c) => embedOf(c)?.id ?? [])),
];

/** Runtime guard for the viewer: `chain` = ids from the page's own dashboard down to the one now drawing. May it embed `target`? Never a repeat, never deeper than MAX_EMBED_DEPTH. */
export const embedAllowed = (chain: readonly number[], target: number): boolean =>
  !chain.includes(target) && chain.length <= MAX_EMBED_DEPTH;

/** How deep embeds go below `id` (0 = embeds nothing); Infinity when they loop. `embeds(id)` = what that dashboard embeds. */
function depthBelow(id: number, embeds: (id: number) => number[], path: readonly number[]): number {
  if (path.includes(id)) return Infinity;
  const below = embeds(id).map((t) => 1 + depthBelow(t, embeds, [...path, id]));
  return below.length ? Math.max(...below) : 0;
}

/** Configurator guard: may dashboard `host` embed `target`? Not itself, not a dashboard that (however indirectly) embeds `host`, not if the chain would pass MAX_EMBED_DEPTH. */
export const canEmbed = (host: number, target: number, embeds: (id: number) => number[]): boolean =>
  target !== host &&
  target > 0 &&
  1 + depthBelow(target, (id) => embeds(id).filter((t) => t !== id), [host]) <= MAX_EMBED_DEPTH;

/** The tabs with every Embed card that points at dashboard `id` made empty again (a dashboard may not show itself). The same array when there is none. */
export function withoutEmbed(tabs: readonly MobileTab[], id: number): MobileTab[] {
  if (!embedIdsOf({ tabs }).includes(id)) return tabs as MobileTab[];
  const clear = (c: MobileCard): MobileCard => {
    if (embedOf(c)?.id !== id) return c;
    const { options: _kept, ...bare } = c; // an Embed card's options are only the target
    return bare;
  };
  return tabs.map((t) => ({ ...t, cards: t.cards.map(clear) }));
}
