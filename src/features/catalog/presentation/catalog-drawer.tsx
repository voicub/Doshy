'use client';
import { useDeferredValue, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { CATALOG, CATEGORIES, KINDS } from '@/features/catalog/domain/catalog.utils';
import {
  groupCategories,
  type CatalogMode,
  type SizeClass,
} from '@/features/catalog/domain/catalog-search.utils';
import {
  MY_PIECES,
  draftFromDef,
  missingKinds,
  type CustomPiece,
} from '@/features/catalog/domain/custom-catalog.utils';
import { useCustom } from '@/features/catalog/application/custom.store';
import { useModelDrop } from '@/features/catalog/application/model-drop.store';
import type { PickedFile } from '@/core/utils/picked-files.utils';
import { clamp } from '@/core/utils/math-util.utils';
import { useStore } from '@/features/plans/application/plans.store';
import { useVp } from '@/core/hooks/use-vp';
import { useCarModels } from '@/features/cars/application/car-model.store';
import { Card, type CardActions } from './catalog-card';
import CatalogLines from '@/features/garden/presentation/catalog-lines';
import CatalogChips from './catalog-chips';
import CatalogFilters from './catalog-filters';
import CatalogOwn from './catalog-own';
import CatalogSearch from './catalog-search';
import ModelImport, { pickedImport, type ImportSource } from './model-import';
import { SplitPartsDialog } from './split-parts-lazy';
import { PolyHavenModelPick } from '@/features/polyhaven/presentation/polyhaven-lazy';
import {
  SketchfabModelPick,
  ModelBudgetMeter,
} from '@/features/models/presentation/sketchfab-lazy';
import { budgetLinesOf } from '@/features/catalog/domain/swap-piece-model.utils';
import { getInjection } from '@/core/di/container';
import '@/features/models/domain/models.module';
import type { IModelReoptimise } from '@/features/models/domain/model-reoptimise.service.interface';
import { MODELS_TYPES } from '@/features/models/domain/models.types';
import { CreditsLink } from '@/features/cars/presentation/car-credits';
import { CarTools } from '@/features/cars/presentation/car-auto';
import PieceBuilder, { type Draft } from './piece-builder';
import { useEditUi } from '@/features/plan-editor/application/edit.store';
import HudPanel from '@/core/components/ui/hud-panel';
import { piecesFileProblem } from '@/features/catalog/application/model-problem.utils';
import { readPiecesFile } from '@/features/plans/application/plan-file.service';
import { useCatalogList } from '@/features/catalog/application/use-catalog-list';
import './catalog-drawer.css';
import './compact-catalog.css';

const CATALOG_DETENTS = ['peek', 'half', 'full'] as const; // on a phone: the list low, the list and the scene, the list alone
const OFFERED = KINDS.filter((k) => !CATALOG[k].legacy && !CATALOG[k].pillar).length; // old car models are not offered, only kept for saved plans

type Modal =
  | { t: 'build'; draft: Draft; editing?: CustomPiece }
  | { t: 'model'; piece?: CustomPiece; source?: ImportSource; light?: true }
  | { t: 'split'; piece: CustomPiece }
  | { t: 'ph' }
  | { t: 'sf'; files?: PickedFile[] }
  | null;
type Note = { text: string; bad?: boolean };
const MODES: { id: CatalogMode; label: string }[] = [
  { id: 'all', label: 'Browse' },
  { id: 'favs', label: 'Favourites' },
  { id: 'recent', label: 'Recent' },
  { id: 'mine', label: MY_PIECES },
];

/** What the card grid says when it has no cards. */
function emptyText(needle: string, mode: CatalogMode): string {
  if (needle)
    return `No match for "${needle}".\nTry another word, or make it yourself in ${MY_PIECES}.`;
  if (mode === 'favs') return 'No favourites yet.\nPress the star on a piece to keep it here.';
  if (mode === 'recent') return 'Nothing placed yet.\nPieces you place show up here.';
  if (mode === 'mine') return 'Nothing here yet.\nPick one of the three ways above.';
  return 'Nothing matches these filters.';
}

/** Arrow keys move between the cards of the grid (up and down by a row). */
function moveFocus(e: KeyboardEvent<HTMLDivElement>) {
  const step = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 0, ArrowUp: 0 }[e.key];
  const target = e.target;
  if (
    step === undefined ||
    !(target instanceof HTMLElement) ||
    !target.classList.contains('cat-main')
  )
    return;
  const mains = [...e.currentTarget.querySelectorAll<HTMLElement>('.cat-main')];
  const cols = getComputedStyle(e.currentTarget).gridTemplateColumns.split(' ').length;
  const delta = e.key === 'ArrowDown' ? cols : e.key === 'ArrowUp' ? -cols : step;
  const to = clamp(mains.indexOf(target) + delta, 0, mains.length - 1);
  e.preventDefault();
  mains[to]?.focus();
}

/**
 * The furniture catalog, docked left in the furniture view. Click a card to place with a ghost that follows the cursor over the 3D scene
 * (Shift keeps placing, Esc cancels), or drag it onto the scene and drop it where it should stand. Search understands plain words
 * ("couch" finds sofas); "My pieces" holds what you made or imported.
 */
export default function CatalogDrawer({ onClose }: { onClose: () => void }) {
  const { vp, coarse } = useVp();
  const tiny = vp !== 'regular'; // compact: 800x480, 1024x600 and phones
  const hasRealModels = useCarModels((s) => Object.keys(s.models).length > 0 || s.autoFetch);
  const tool = useStore((s) => s.tool);
  const setTool = useStore((s) => s.setTool);
  const items = useStore((s) => s.plan.items);
  const recent = useEditUi((s) => s.recent);
  const pieces = useCustom((s) => s.pieces);
  const favs = useCustom((s) => s.favs);
  const [q, setQ] = useState('');
  const [mode, setMode] = useState<CatalogMode>('all');
  const [group, setGroup] = useState('all');
  const [cat, setCat] = useState<string | null>(null);
  const [body, setBody] = useState<string | null>(null);
  const [size, setSize] = useState<SizeClass | null>(null);
  const [modal, setModal] = useState<Modal>(null);
  const [note, setNote] = useState<Note | null>(null);
  const grid = useRef<HTMLDivElement>(null);
  const needle = useDeferredValue(q.trim());
  // files dropped on the app (docs/models.md): the finder opens on "From my computer" with them chosen
  const dropped = useModelDrop((s) => s.files);
  useEffect(() => {
    if (!dropped) return;
    useModelDrop.getState().take();
    setMode('mine');
    setModal({ t: 'sf', files: dropped });
  }, [dropped]);
  const active = tool.startsWith('add:') ? tool.slice(4) : null;

  const groups = useMemo(() => groupCategories(CATEGORIES), []);
  const counts = useMemo(() => {
    const n: Record<string, number> = {};
    for (const k of KINDS)
      if (!CATALOG[k].pillar && !CATALOG[k].legacy)
        n[CATALOG[k].cat] = (n[CATALOG[k].cat] ?? 0) + 1; // pillars are drawn in Plan mode
    return n;
  }, []);
  const pieceOf = useMemo(() => new Map(pieces.map((p) => [p.kind, p])), [pieces]);
  const mineKinds = useMemo(() => [...pieces].reverse().map((p) => p.kind), [pieces]);
  const missing = useMemo(() => missingKinds(pieces, items), [pieces, items]);
  const modelLines = useMemo(() => budgetLinesOf(pieces, items), [pieces, items]);
  const favSet = useMemo(() => new Set(favs), [favs]);
  const hasCars = useMemo(() => items.some((i) => CATALOG[i.kind]?.car), [items]);
  const { kinds, shown, end, rove, setRove } = useCatalogList({
    needle,
    mode,
    group,
    cat,
    body,
    size,
    groups,
    mineKinds,
    favs,
    recent,
  });

  // card callbacks are created once (they read the latest state through a ref), so cards that did not change skip rendering
  const live = useRef({ active, setTool, tiny, onClose });
  live.current = { active, setTool, tiny, onClose };
  const act = useMemo<CardActions>(
    () => ({
      pick: (k) => {
        const l = live.current;
        setNote(null);
        l.setTool(l.active === k ? 'select' : `add:${k}`);
        if (l.tiny && l.active !== k) l.onClose(); // the sheet gets out of the way: the piece waits on the canvas for a tap on the floor (EditStrip)
      },
      fav: (k) => useCustom.getState().toggleFav(k),
      tweak: (k) => setModal({ t: 'build', draft: draftFromDef(CATALOG[k]) }),
      edit: (p) =>
        setModal(
          p.model
            ? { t: 'model', piece: p }
            : {
                t: 'build',
                draft: { name: p.name, parts: p.parts, light: p.light, wall: p.wall },
                editing: p,
              },
        ),
      del: (p) => {
        const used = useStore.getState().plan.items.filter((i) => i.kind === p.kind).length;
        const text = used
          ? `Remove "${p.name}"? The ${used} in your plan will turn into grey boxes.`
          : `Remove "${p.name}"?`;
        if (confirm(text)) useCustom.getState().remove(p.kind);
      },
      light: (p) => setModal({ t: 'model', piece: p, light: true }),
      split: (p) => setModal({ t: 'split', piece: p }),
      restore: (p) =>
        void getInjection<IModelReoptimise>(MODELS_TYPES.Reoptimise)
          .restore(p.kind)
          .then(() => setNote({ text: `${p.name} uses its original model again.` }))
          .catch((e: unknown) =>
            setNote({
              text: e instanceof Error ? e.message : 'Could not restore the original model.',
              bad: true,
            }),
          ),
      focus: setRove,
    }),
    [setRove],
  );

  const done = (placeKind?: string) => {
    setModal(null);
    if (!placeKind) return;
    setMode('mine');
    setQ('');
    setTool(`add:${placeKind}`);
    if (tiny) onClose();
  };
  const importPieces = async (f: File) => {
    try {
      const n = await readPiecesFile(f);
      setNote({
        text: n
          ? `Added ${n} piece${n === 1 ? '' : 's'} to My pieces.`
          : 'Those pieces are already here.',
      });
    } catch (e) {
      setNote({ text: `Could not import. ${piecesFileProblem(e)}`, bad: true });
    }
  };
  const chooseGroup = (id: string) => {
    setGroup(id);
    setCat(null);
    setBody(null);
  };
  const chooseCat = (c: string | null) => {
    setCat(c);
    setBody(null);
  };
  const pickMode = (m: CatalogMode) => {
    setMode(m);
    setNote(null);
    setQ('');
  };
  const filter = { group, cat, body, size };

  return (
    <HudPanel
      title="Furniture"
      meta={`${kinds.length} / ${OFFERED + pieces.length}`}
      onClose={onClose}
      className="drawer dock-left catalog"
      detents={CATALOG_DETENTS}
    >
      <CatalogSearch
        value={q}
        onChange={setQ}
        keyboardSearch={tiny || coarse}
        tiny={tiny}
        placing={!!active}
        firstKind={kinds[0]}
        onPlace={(k) => setTool(`add:${k}`)}
        onCancelPlace={() => setTool('select')}
        onClose={onClose}
        grid={grid}
      />

      {tiny ? (
        <CatalogChips
          modes={MODES}
          mode={mode}
          searching={!!needle}
          missing={missing.length > 0}
          onMode={pickMode}
          groups={groups}
          counts={counts}
          filter={filter}
          onGroup={chooseGroup}
          onCat={chooseCat}
          onBody={setBody}
          onSize={setSize}
          more={
            hasRealModels || hasCars ? (
              <>
                <CreditsLink />
                <CarTools />
              </>
            ) : undefined
          }
        />
      ) : (
        <CatalogFilters
          modes={MODES}
          mode={mode}
          needle={needle}
          missing={missing.length > 0}
          onMode={pickMode}
          groups={groups}
          counts={counts}
          filter={filter}
          onGroup={chooseGroup}
          onCat={chooseCat}
          onBody={setBody}
          onSize={setSize}
        />
      )}

      {!needle && mode === 'mine' && (
        <CatalogOwn
          missing={missing.length}
          onImportModel={() => setModal({ t: 'model' })}
          onImportPolyHaven={() => setModal({ t: 'ph' })}
          onFindModel={() => setModal({ t: 'sf' })}
          onBuild={() => setModal({ t: 'build', draft: { name: 'My piece', parts: [] } })}
          onCopy={() => {
            pickMode('all');
            setNote({
              text: 'Press the copy icon on any piece to change it and keep your own version.',
            });
          }}
          onImportFile={(f) => void importPieces(f)}
        />
      )}
      {!needle && mode === 'mine' && modelLines.length > 0 && (
        <ModelBudgetMeter lines={modelLines} />
      )}
      {note && (
        <p className={`field-note${note.bad ? ' warn' : ' ok'}`} role="status">
          {note.text}
        </p>
      )}
      {!tiny && (
        <>
          <CreditsLink />
          <CarTools />
        </>
      )}

      {!needle && mode === 'all' && <CatalogLines />}
      <div className="cards" ref={grid} role="list" aria-label="Pieces" onKeyDown={moveFocus}>
        {kinds.slice(0, shown).map((k, i) => (
          <Card
            key={k}
            k={k}
            i={i}
            active={active === k}
            fav={favSet.has(k)}
            tab={i === rove}
            coarse={coarse}
            piece={pieceOf.get(k)}
            act={act}
          />
        ))}
        {shown < kinds.length && (
          <div ref={end} aria-hidden style={{ gridColumn: '1 / -1', height: 1 }} />
        )}
        {!kinds.length && <p className="empty">{emptyText(needle, mode)}</p>}
      </div>

      {modal?.t === 'build' && (
        <PieceBuilder draft={modal.draft} editing={modal.editing} onClose={done} />
      )}
      {modal?.t === 'model' && (
        <ModelImport
          piece={modal.piece}
          source={modal.source}
          makeLight={modal.light}
          onFiles={(files) => setModal({ t: 'sf', files })}
          onClose={done}
        />
      )}
      {modal?.t === 'split' && <SplitPartsDialog mode="piece" piece={modal.piece} onClose={done} />}
      {modal?.t === 'ph' && (
        <PolyHavenModelPick
          onPicked={(item, file) =>
            setModal({ t: 'model', source: { kind: 'polyhaven', item, file } })
          }
          onClose={() => setModal(null)}
        />
      )}
      {modal?.t === 'sf' && (
        <SketchfabModelPick
          title={modal.files ? 'Add a 3D model' : undefined}
          initialFiles={modal.files}
          onPicked={(m) => setModal({ t: 'model', source: pickedImport(m) })}
          onClose={() => setModal(null)}
        />
      )}
    </HudPanel>
  );
}
