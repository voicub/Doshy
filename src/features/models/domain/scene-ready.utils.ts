import { levelIdOf } from '@/features/plans/domain/levels.utils';
import type { Item, Plan } from '@/features/plans/domain/plan.model';
import type { LevelView, View } from '@/features/plans/domain/plan-view-state.model';
import { isolationOf, itemsIn } from '@/features/plans/domain/room-isolate.utils';
import { levelVisibility } from '@/features/scene3d/domain/level-visibility.utils';
import type { ItemSkin } from './model-skin.utils';

/**
 * The "scene ready" gate, pure part: which imported models (and their skin pictures) the loaded plan draws, how long the loading splash may wait for them, and the
 * small pool that fetches them (docs/performance-load.md, "The splash waits for the models").
 */

/** The longest the splash waits when a model has to come from the server. */
export const FIRST_LOAD_MAX_MS = 12_000;
/** ... when every model is already kept in this browser (IndexedDB): only parsing and uploading is left. */
export const CACHED_MAX_MS = 5_000;
/** ... in an embedded card (`?embed=1`) that has to fetch: a card should not look blank for long. */
export const EMBED_MAX_MS = 8_000;
/** The splash never waits longer than this for the plan itself (and the stores that name the models) to arrive: the dashboard shows its own connecting state then. */
export const START_WAIT_MS = 6_000;
/** Models fetched and parsed at once: enough to hide the network, few enough to leave the main thread to the splash. */
export const PREFETCH_CAP = 4;
/** Frames the scene must draw with the models in place before the splash leaves, and the longest wait for them. */
export const SHOWN_FRAMES = 2;
export const SHOWN_WAIT_MS = 700;

/** A placed piece, as far as the gate cares. */
export type SceneItem = { kind: string; skin?: ItemSkin };

/** What a plan needs before it looks finished: model files and the skin pictures laid over them, each once. */
export type GateKeys = { models: string[]; skins: string[] };

/** Skin pictures share the key space of the model ids (`[A-Za-z0-9_-]`) through a prefix with a colon. */
export const skinGateKey = (tex: string): string => `skin:${tex}`;

/** How long to wait: shorter when nothing has to travel (every model is in this browser) and in a card. */
export function maxWaitMs(embed: boolean, cached: boolean): number {
  if (cached) return CACHED_MAX_MS;
  return embed ? EMBED_MAX_MS : FIRST_LOAD_MAX_MS;
}

/**
 * The distinct model files and skin pictures the given pieces draw. `modelOf` says which stored model a kind uses (null: none, or a stand-in for a model
 * this device does not have, which can never load). A skin only counts on a piece that has a model to put it on.
 */
export function gateKeysOf(
  items: Iterable<SceneItem>,
  modelOf: (kind: string) => string | null,
): GateKeys {
  const models = new Set<string>();
  const skins = new Set<string>();
  for (const item of items) {
    const id = modelOf(item.kind);
    if (!id) continue;
    models.add(id);
    for (const m of Object.values(item.skin?.materials ?? {})) skins.add(m.tex);
  }
  return { models: [...models], skins: [...skins] };
}

/** Runs `task` over `items`, at most `cap` at a time, in order. Never rejects what a task throws: the caller's task settles its own errors. */
export async function runLimited<T>(
  items: readonly T[],
  cap: number,
  task: (item: T) => Promise<void>,
): Promise<void> {
  let next = 0;
  const worker = async (): Promise<void> => {
    while (next < items.length) await task(items[next++]);
  };
  await Promise.all(Array.from({ length: Math.min(cap, items.length) }, worker));
}

/** The part of a catalog entry that names a stored model: an imported piece (`model`, with `missing` for a stand-in of a model this device lacks) or a catalogue car. */
export type ModelDef = { model?: { id: string; missing?: true }; car?: { id: string } };

/**
 * The stored model a placed kind draws once it has loaded, or null (a plain piece; an imported piece whose model this device does not have; a car without a real model:
 * the built-in car is drawn at once). `carModels` maps a catalogue car id to its fitted real model (`resource`).
 */
export function modelIdOfKind(
  kind: string,
  catalog: Readonly<Record<string, ModelDef | undefined>>,
  carModels: Readonly<Record<string, { resource: string } | undefined>>,
): string | null {
  const def = catalog[kind];
  if (def?.model) return def.model.missing ? null : def.model.id;
  return (def?.car && carModels[def.car.id]?.resource) || null;
}

/** The slice of the plan store the first picture depends on. */
type SceneView = {
  plan: Plan;
  view: View;
  activeLevel: string;
  levelView: LevelView;
  isolatedRoom: string | null;
  isolateOpen: boolean;
};

/**
 * The pieces the first picture shows: in a room view (`isolatedRoom`, an embedded `view=room:`) the room's own; otherwise every piece on the storeys that are shown.
 * Other storeys load after the splash has gone (their pieces ask for their own files when they are drawn). The 2D plan editor shows none.
 */
export function itemsInView(s: SceneView): Item[] {
  if (s.view === 'plan') return [];
  const zone = isolationOf(s);
  if (zone) return itemsIn(s.plan, zone);
  const { visible } = levelVisibility(s.plan.levels, s.view, s.activeLevel, s.levelView, false);
  return s.plan.items.filter((i) => visible[levelIdOf(s.plan, i)]);
}
