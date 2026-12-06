'use client';
import {
  ClockCounterClockwiseIcon,
  FilmSlateIcon,
  ListMagnifyingGlassIcon,
} from '@phosphor-icons/react';
import { useEventsUi } from '@/features/time-machine/application/events-ui.store';
import { toggleReplay, useReplay } from '@/features/replay/application/replay.store';
import { useChromeUi } from '@/core/components/ui/chrome-ui.store';
import Segmented from '@/core/components/ui/segmented';
import type { Environment } from '@/features/plans/domain/plan-view-state.model';
import { useStore } from '@/features/plans/application/plans.store';
import { useDeclutter } from '@/features/scene3d/application/declutter-state.store';
import LevelViewToggle from '@/features/plans/presentation/level-view-toggle';
import LiveLayerSwitch from '@/features/live/presentation/live-layer-switch';
import { LayersList } from '@/features/time-machine/presentation/layers-panel';
import LayerLegends from '@/features/time-machine/presentation/layer-legends';
import { Group } from '@/features/sky/presentation/compact-sky';

const ENVS: readonly Environment[] = ['studio', 'garden'];

/** Scene options of the Live view: layer, levels, environment, cut-away, declutter and cinema. */
export function SceneControls({ onCinema }: { onCinema: () => void }) {
  const environment = useStore((s) => s.environment);
  const setEnvironment = useStore((s) => s.setEnvironment);
  const cutaway = useStore((s) => s.cutaway);
  const replayOpen = useReplay((s) => s.open);
  const setCutaway = useStore((s) => s.setCutaway);
  const declutter = useDeclutter((s) => s.on);
  const setDeclutter = useDeclutter((s) => s.set);
  return (
    <>
      <div className="cm-embed">
        <LiveLayerSwitch />
      </div>
      <Group label="Layers">
        <LayersList />
        <LayerLegends />
      </Group>
      <div className="cm-embed">
        <LevelViewToggle />
      </div>
      <Group label="Surroundings">
        <Segmented
          className="cm-seg"
          label="Environment"
          value={environment}
          options={ENVS}
          onChange={setEnvironment}
        />
      </Group>
      <div className="more-grid">
        <button
          type="button"
          className={`more-row ${cutaway ? 'active' : ''}`}
          aria-pressed={cutaway}
          onClick={() => setCutaway(!cutaway)}
        >
          <span className="more-text">
            Cut-away walls
            <small>{cutaway ? 'All walls low' : 'Auto: walls facing you are cut'}</small>
          </span>
        </button>
        <button
          type="button"
          className={`more-row ${declutter ? 'active' : ''}`}
          aria-pressed={declutter}
          onClick={() => setDeclutter(!declutter)}
        >
          <span className="more-text">Tidy labels</span>
        </button>
        <button
          type="button"
          className={`more-row ${replayOpen ? 'active' : ''}`}
          aria-pressed={replayOpen}
          onClick={() => {
            toggleReplay();
            useChromeUi.getState().setTools(false);
          }}
        >
          <ClockCounterClockwiseIcon size={18} />
          <span className="more-text">
            History replay<small>Scrub the last 24 hours, 7 or 30 days</small>
          </span>
        </button>
        <button
          type="button"
          className="more-row"
          onClick={() => {
            useEventsUi.getState().show();
            useChromeUi.getState().setTools(false);
          }}
        >
          <ListMagnifyingGlassIcon size={18} />
          <span className="more-text">
            Events<small>Doors, motion, appliances and heating</small>
          </span>
        </button>
        <button type="button" className="more-row" onClick={onCinema}>
          <FilmSlateIcon size={18} />
          <span className="more-text">Cinema</span>
        </button>
      </div>
    </>
  );
}
