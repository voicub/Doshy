'use client';
import { ArrowLeftIcon, ArrowsClockwiseIcon } from '@phosphor-icons/react';
import { useId, useMemo, useState } from 'react';
import Eyebrow from '@/core/components/ui/eyebrow';
import PanelState from '@/core/components/ui/panel-state';
import Segmented from '@/core/components/ui/segmented';
import { useHaStatus } from '@/features/devices/application/use-ha-status';
import { useStore } from '@/features/plans/application/plans.store';
import { useRackEditable } from '@/features/racks/application/use-rack-edit';
import {
  importIntoRack,
  linkRackDoor,
  useRackScan,
} from '@/features/racks/application/use-rack-import';
import { refreshMounted } from '@/features/racks/domain/rack-import-refresh.utils';
import { buildCandidates, linkedEntityIds } from '@/features/racks/domain/rack-import.utils';
import { previewImport, type Skipped } from '@/features/racks/domain/rack-import-preview.utils';
import { IMPORT_RULES_TEXT } from '@/features/racks/domain/rack-import-table.constants';
import {
  defaultRack,
  doorOffer,
  keepPicks,
  kindGroups,
  placeOrder,
  rackChoices,
  rowsOf,
  type PlaceMode,
  type RowPick,
  type WizardPicks,
} from '@/features/racks/domain/rack-import-view.utils';
import { useToolMessage } from '@/features/tools/application/tool-message.store';
import RackImportLightOffer from './rack-import-light-offer';
import RackImportRefreshOffer from './rack-import-refresh-offer';
import RackImportOrder from './rack-import-order';
import RackImportPreview from './rack-import-preview';
import RackImportRow from './rack-import-row';
import './rack-import.css';

const MODES: readonly PlaceMode[] = ['top', 'order'];
const MODE_WORD: Record<PlaceMode, string> = { top: 'Top down', order: 'By your order' };

type Done = { added: number; rackName: string; skipped: Skipped[] };

type Props = {
  /** The rack to fill. Without one the wizard asks which rack (the roomiest is chosen first). */
  rackId?: string;
  onClose: () => void;
};

const plural = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;

/**
 * Import from Home Assistant: reads the states and the registry (never writes to Home Assistant), offers the rack equipment it recognises with its guessed kind and entities, shows
 * where each ticked device would land and adds them to one rack as ONE undo step. Pieces already in the plan are never touched or added twice. It loads only when opened.
 */
export default function RackImportWizard({ rackId, onClose }: Props) {
  const titleId = useId();
  const scan = useRackScan();
  const ha = useHaStatus();
  const plan = useStore((s) => s.plan);
  const editable = useRackEditable();
  const [touched, setTouched] = useState<WizardPicks>({});
  const [chosen, setChosen] = useState<string | undefined>(rackId);
  const [mode, setMode] = useState<PlaceMode>('top');
  const [manual, setManual] = useState<string[]>([]);
  const [done, setDone] = useState<Done | null>(null);
  const [doorNote, setDoorNote] = useState('');

  const known = useMemo(
    () => Object.fromEntries(scan.states.map((s) => [s.entity_id, s])),
    [scan.states],
  );
  const linked = useMemo(() => linkedEntityIds(plan), [plan]);
  const scanned = useMemo(
    () => buildCandidates(scan.states, scan.registry, linked),
    [scan.states, scan.registry, linked],
  );
  // a bare piece of the plan that a candidate stands for is not proposed a second time
  const candidates = useMemo(() => {
    const { adopted } = refreshMounted(plan, scanned);
    return scanned.map((c) => (adopted.has(c.key) ? { ...c, alreadyLinked: true } : c));
  }, [plan, scanned]);
  const picks = useMemo(() => keepPicks(candidates, touched), [candidates, touched]);
  const choices = useMemo(() => rackChoices(plan), [plan]);
  const rack = defaultRack(choices, chosen);
  const order = useMemo(
    () => placeOrder(candidates, picks, mode, manual),
    [candidates, picks, mode, manual],
  );
  const preview = useMemo(
    () => (rack ? previewImport(plan, rack, candidates, picks, order) : null),
    [plan, rack, candidates, picks, order],
  );
  const offer = useMemo(
    () => (rack ? doorOffer(plan, rack, known, scan.registry) : null),
    [plan, rack, known, scan.registry],
  );
  const kinds = useMemo(() => kindGroups(), []);
  const rackName = choices.find((r) => r.id === rack)?.name ?? 'the rack';
  const rows = rowsOf(candidates);
  const firstScan = scan.busy && !scan.registry && !scan.registryFailed;

  const apply = () => {
    if (!rack || !preview) return;
    const out = importIntoRack(rack, preview.lines);
    if (!out) return;
    const skipped: Skipped[] = [
      ...preview.skipped,
      ...(out.left > 0
        ? [{ key: 'left', name: plural(out.left, 'device', 'devices'), why: 'no longer fit.' }]
        : []),
    ];
    useToolMessage
      .getState()
      .say(`Added ${plural(out.ids.length, 'device', 'devices')} to ${rackName}.`);
    if (skipped.length === 0) return onClose();
    setDone({ added: out.ids.length, rackName, skipped });
  };

  const body = () => {
    if (firstScan) return <PanelState loading label="Reading Home Assistant" />;
    if (scan.states.length === 0)
      return (
        <PanelState
          error={ha.error ?? true}
          errorTitle="Home Assistant is not connected"
          errorText="Doshy has no devices to read yet. Check the connection in Settings, then check again."
          still="Your rack and its equipment still work."
          onRetry={() => scan.scan(true)}
        />
      );
    if (choices.length === 0)
      return (
        <p className="hint">
          This plan has no rack yet. Add a rack from the catalog, then come back to fill it.
        </p>
      );
    return (
      <>
        {scan.registryFailed && (
          <p className="field-note">
            The device list of Home Assistant could not be read, so devices are grouped by their
            names.
          </p>
        )}
        {scan.registry?.source === 'template' && (
          <p className="field-note">
            This Home Assistant token cannot read the device registry, so devices are grouped by
            area and name only.
          </p>
        )}
        {offer && rack && (
          <div className="rki-door">
            <p>
              <b>{offer.name}</b> looks like the door of this rack. Linked, the rack shows when the
              door is open.
            </p>
            <button
              type="button"
              className="btn"
              disabled={!editable}
              onClick={() => {
                if (linkRackDoor(rack, offer.entity))
                  setDoorNote(`${offer.name} is now the door of ${rackName}.`);
              }}
            >
              Use {offer.name} as the door of this rack
            </button>
          </div>
        )}
        <RackImportRefreshOffer
          plan={plan}
          candidates={scanned}
          editable={editable}
          onDone={setDoorNote}
        />
        {rack && (
          <RackImportLightOffer
            plan={plan}
            rack={rack}
            rackName={rackName}
            known={known}
            registry={scan.registry}
            editable={editable}
            onLinked={setDoorNote}
          />
        )}
        <div className="rki-controls">
          <label className="rki-rack">
            <span className="eyebrow">Rack</span>
            <select value={rack} onChange={(e) => setChosen(e.target.value)}>
              {choices.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}, {r.free} of {r.cap} U free
                </option>
              ))}
            </select>
          </label>
          <Segmented
            label="Where to place them"
            value={mode}
            options={MODES}
            format={(m) => MODE_WORD[m]}
            onChange={(m) => {
              if (m === 'order' && manual.length === 0) setManual(order);
              setMode(m);
            }}
          />
        </div>
        {rows.length === 0 ? (
          <p className="hint">
            Nothing that looks like rack equipment was found. Doshy looks for the devices below.
          </p>
        ) : (
          <ul className="rki-rows">
            {rows.map((c) => (
              <RackImportRow
                key={c.key}
                c={c}
                pick={picks[c.key]}
                linked={linked}
                states={known}
                kinds={kinds}
                editable={editable}
                onChange={(next: RowPick) => setTouched((t) => ({ ...t, [c.key]: next }))}
              />
            ))}
          </ul>
        )}
        {mode === 'order' && (
          <RackImportOrder candidates={candidates} order={order} onOrder={setManual} />
        )}
        {preview && rows.length > 0 && (
          <RackImportPreview
            preview={preview}
            rackName={rackName}
            editable={editable}
            onApply={apply}
          />
        )}
        <details className="rkp-sec rki-rules">
          <summary>How Doshy guesses</summary>
          <ul>
            {IMPORT_RULES_TEXT.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
        </details>
      </>
    );
  };

  return (
    <section
      className="rkp-sec rki"
      aria-labelledby={titleId}
      onKeyDown={(e) => {
        if (e.key !== 'Escape') return;
        e.stopPropagation();
        onClose();
      }}
    >
      <header className="rk-picker-head">
        <button type="button" className="btn ghost" onClick={onClose}>
          <ArrowLeftIcon size={14} aria-hidden /> Back to the rack
        </button>
        <Eyebrow as="h3" id={titleId}>
          Import from Home Assistant
        </Eyebrow>
      </header>
      <p className="field-note">
        Doshy reads your Home Assistant and suggests the rack equipment it finds. Nothing is written
        to Home Assistant and nothing already in a rack changes.
      </p>
      {done ? (
        <div className="rki-done">
          <p>
            Added {plural(done.added, 'device', 'devices')} to {done.rackName}.
          </p>
          <ul className="rki-skipped" aria-label="Not added">
            {done.skipped.map((s) => (
              <li key={s.key}>
                <b>{s.name}</b> {s.why}
              </li>
            ))}
          </ul>
          <button type="button" className="btn primary" onClick={onClose}>
            Back to the rack
          </button>
        </div>
      ) : (
        <>
          <div className="rki-bar">
            <button
              type="button"
              className="btn"
              disabled={scan.busy}
              onClick={() => scan.scan(true)}
            >
              <ArrowsClockwiseIcon size={14} aria-hidden /> {scan.busy ? 'Checking' : 'Check again'}
            </button>
          </div>
          {body()}
        </>
      )}
      <p className="rki-live" role="status" aria-live="polite">
        {done
          ? `Added ${plural(done.added, 'device', 'devices')} to ${done.rackName}.${
              done.skipped.length
                ? ` ${plural(done.skipped.length, 'device was', 'devices were')} not added.`
                : ''
            }`
          : doorNote}
      </p>
    </section>
  );
}
