'use client';
import dynamic from 'next/dynamic';
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import HudPanel from '@/core/components/ui/hud-panel';
import Plate from '@/core/components/ui/plate';
import Rule from '@/core/components/ui/rule';
import { useVp } from '@/core/hooks/use-vp';
import { useStore } from '@/features/plans/application/plans.store';
import { useRackUi } from '@/features/racks/application/rack-ui.store';
import { useRackEditable } from '@/features/racks/application/use-rack-edit';
import { useRackData, useRackLive } from '@/features/racks/application/use-rack-panel';
import type { ElevationGap } from '@/features/racks/domain/rack-elevation.utils';
import { gearDefOf, isRackItem, rackDefOf } from '@/features/racks/domain/rack-geometry.utils';
import { kindLabel } from '@/features/racks/domain/rack-names.utils';
import RackDeviceRow from './rack-device-row';
import RackDoorChip from './rack-door-chip';
import RackElevation from './rack-elevation';
import RackHeader from './rack-header';
import RackInspectorGear from './rack-inspector-gear';
import RackPanelTools from './rack-panel-tools';
import RackPicker from './rack-picker';
import RackSearch from './rack-search';
import './rack-inspector.css';
import './rack-panel.css';
import './rack-picker.css';

// The import wizard is its own lazy chunk: nothing of it loads until the button is pressed.
const RackImportWizard = dynamic(() => import('@/features/racks/presentation/rack-import-wizard'), {
  loading: () => <p className="hint">Opening the importer</p>,
});

type Note = { text: string; undo: boolean; n: number };

/**
 * The Rack panel: the rack's name and capacity, its doors, the front or rear elevation to scale (select, drag, move by keys), the equipment picker, and the inspector of the selected device.
 * A right-hand panel on a regular screen and a sheet with detents on a small one. It mounts only while a rack is open (`useRackUi.open`), so none of it loads before that.
 */
export default function RackPanel() {
  const open = useRackUi((s) => s.open);
  const face = useRackUi((s) => s.face);
  const selected = useRackUi((s) => s.selected);
  const items = useStore((s) => s.plan.items);
  const { rack, mounted } = useRackData(open);
  const racks = useMemo(() => items.filter(isRackItem), [items]);
  const live = useRackLive(mounted);
  const editable = useRackEditable();
  const coarse = useVp().coarse;
  const [picker, setPicker] = useState<{ gap: ElevationGap | null } | null>(null);
  const [wizard, setWizard] = useState(false);
  const [note, setNote] = useState<Note | null>(null);
  const bump = useRef(0);
  const say = useCallback(
    (text: string, undo = false) => setNote({ text, undo, n: ++bump.current }),
    [],
  );
  const body = useRef<HTMLDivElement>(null);
  const selectedItem = mounted.find((i) => i.id === selected);

  // the rack was deleted (or undone away) while its panel was open
  useEffect(() => {
    if (open && !rack) useRackUi.getState().closeRack();
  }, [open, rack]);
  // a pick in 3D, a search or a locate brings the device into view (only when the selection changes: a rebuilt list must not pull the scroll back)
  useEffect(() => {
    if (!selected) return;
    body.current
      ?.querySelector(`[data-rk-id="${CSS.escape(selected)}"]`)
      ?.scrollIntoView({ block: 'nearest' });
  }, [selected]);
  // each rack starts on its own: no picker or importer carried over from another
  useEffect(() => {
    setPicker(null);
    setWizard(false);
    setNote(null);
  }, [open]);

  if (!rack || !open) return null;
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'Escape' || (!picker && !wizard)) return;
    e.preventDefault(); // used: one Escape leaves the picker, the next one closes the panel
    setPicker(null);
    setWizard(false);
  };
  const otherFace = mounted.filter((i) => {
    const g = gearDefOf(i.kind)?.gear;
    return !!g && g.u > 0 && (i.mount?.face === 'rear') !== (face === 'rear');
  }).length;

  return (
    <HudPanel
      title="Rack"
      meta={rack.gear?.label ? kindLabel(rack.kind) : undefined}
      onClose={() => useRackUi.getState().closeRack()}
      className="rkp sheet"
      detents={['peek', 'half', 'full']}
      initial="half"
    >
      <div ref={body} className="rkp-body" onKeyDown={onKeyDown}>
        {wizard ? (
          <RackImportWizard rackId={rack.id} onClose={() => setWizard(false)} />
        ) : picker ? (
          <RackPicker
            rack={rack}
            items={items}
            face={face}
            gap={picker.gap}
            editable={editable}
            onClose={() => setPicker(null)}
            say={say}
          />
        ) : (
          <>
            <RackSearch />
            <RackHeader rack={rack} racks={racks} />
            <Rule variant="double" />
            <RackDoorChip rack={rack} editable={editable} />
            <RackPanelTools
              rack={rack}
              face={face}
              other={otherFace}
              editable={editable}
              onAdd={() => setPicker({ gap: null })}
              onImport={() => setWizard(true)}
              say={say}
            />
            <p
              className="rkp-note"
              role="status"
              aria-live="polite"
              data-empty={note ? undefined : ''}
            >
              {note?.text}
              {note?.undo && (
                <>
                  {' '}
                  <button type="button" className="btn" onClick={() => useStore.getState().undo()}>
                    Undo
                  </button>
                </>
              )}
            </p>
            <Plate ticks className="rkp-plate">
              <RackElevation
                rack={rack}
                items={items}
                face={face}
                live={live}
                editable={editable}
                coarse={coarse}
                selected={selected}
                say={say}
                onAdd={(gap) => setPicker({ gap })}
              />
            </Plate>
            {selectedItem ? (
              <>
                <RackDeviceRow
                  rack={rack}
                  item={selectedItem}
                  items={items}
                  capacity={rackDefOf(rack.kind)?.rack.u ?? 0}
                  editable={editable}
                  say={say}
                />
                <details className="rkp-sec rk-device" open>
                  <summary>Device settings</summary>
                  <RackInspectorGear item={selectedItem} />
                </details>
              </>
            ) : (
              <p className="hint rkp-empty">
                {mounted.length
                  ? 'Select a device to move it or link it to Home Assistant. Drag one to another U.'
                  : 'This rack is empty. Press a dashed slot to add equipment, or import what Home Assistant knows.'}
              </p>
            )}
          </>
        )}
      </div>
    </HudPanel>
  );
}
