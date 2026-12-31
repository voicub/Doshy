'use client';
import { FilmSlateIcon, XIcon } from '@phosphor-icons/react';
import { useEffect, useRef } from 'react';
import { useChromeUi } from '@/core/components/ui/chrome-ui.store';
import HudPanel from '@/core/components/ui/hud-panel';
import Eyebrow from '@/core/components/ui/eyebrow';
import Segmented from '@/core/components/ui/segmented';
import { useVp } from '@/core/hooks/use-vp';
import useFocusTrap from '@/core/hooks/use-focus-trap';
import useRestoreFocus from '@/core/hooks/use-restore-focus';
import { useDeclutter } from '@/features/scene3d/application/declutter-state.store';
import type { Environment } from '@/features/plans/domain/plan-view-state.model';
import { levelsOf } from '@/features/plans/domain/levels.utils';
import { useStore } from '@/features/plans/application/plans.store';
import { useExploded } from '@/core/lib/exploded.store';
import { useWalkActive } from '@/features/walkthrough/application/walk.store';
import { Group, SkyControls } from '@/features/sky/presentation/compact-sky';
import SeasonPreview from '@/features/vegetation/presentation/season-preview';
import CompassHud from './compass-hud';
import '@/core/components/ui/compact-chrome.css';
import './scene-popover.css';

const ENVS: readonly Environment[] = ['studio', 'garden'];
const LEVEL_VIEWS = ['all', 'upTo', 'only'] as const;
const LEVEL_LABEL = { all: 'All levels', upTo: 'Up to here', only: 'Only here' } as const;

/** The options of the house view that are not a layer: levels shown, surroundings, cut-away walls, tidy labels, cinema. */
function ViewOptions({ onCinema }: { onCinema: () => void }) {
  const environment = useStore((s) => s.environment);
  const setEnvironment = useStore((s) => s.setEnvironment);
  const cutaway = useStore((s) => s.cutaway);
  const setCutaway = useStore((s) => s.setCutaway);
  const levelView = useStore((s) => s.levelView);
  const setLevelView = useStore((s) => s.setLevelView);
  const manyLevels = useStore((s) => levelsOf(s.plan).length > 1);
  const declutter = useDeclutter((s) => s.on);
  const setDeclutter = useDeclutter((s) => s.set);
  return (
    <>
      {manyLevels && (
        <Group label="Levels shown">
          <Segmented
            className="cm-seg"
            label="Levels shown"
            value={levelView}
            options={LEVEL_VIEWS}
            onChange={setLevelView}
            format={(v) => LEVEL_LABEL[v]}
          />
        </Group>
      )}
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
        <ExplodedRow />
        <TidyLabels on={declutter} set={setDeclutter} />
        <button type="button" className="more-row" onClick={onCinema}>
          <FilmSlateIcon size={18} />
          <span className="more-text">Cinema</span>
        </button>
      </div>
    </>
  );
}

function ExplodedRow() {
  const on = useExploded((s) => s.amount > 0);
  const walking = useWalkActive(); // first person is not available while the house is apart
  return (
    <button
      type="button"
      className={`more-row ${on ? 'active' : ''}`}
      aria-pressed={on}
      disabled={walking}
      onClick={() => useExploded.getState().toggle()}
    >
      <span className="more-text">
        Exploded view
        <small>{on ? 'Put the house back together' : 'Lift the levels or layers apart (O)'}</small>
      </span>
    </button>
  );
}

function TidyLabels({ on, set }: { on: boolean; set: (v: boolean) => void }) {
  return (
    <button
      type="button"
      className={`more-row ${on ? 'active' : ''}`}
      aria-pressed={on}
      onClick={() => set(!on)}
    >
      <span className="more-text">
        Tidy labels
        <small>Keeps labels apart and folds piles into one marker</small>
      </span>
    </button>
  );
}

/** Everything the Scene popover holds; in Link mode only the label option applies. */
function SceneBody({ close }: { close: () => void }) {
  const link = useStore((s) => s.view === 'ha');
  const declutter = useDeclutter((s) => s.on);
  const setDeclutter = useDeclutter((s) => s.set);
  if (link)
    return (
      <div className="more-grid">
        <TidyLabels on={declutter} set={setDeclutter} />
      </div>
    );
  return (
    <>
      <ViewOptions
        onCinema={() => {
          useStore.getState().setCinema(true);
          close();
        }}
      />
      <SkyControls seasonPreview={<SeasonPreview />} />
      <Group label="Compass">
        <CompassHud variant="inline" />
      </Group>
    </>
  );
}

/** The popover under the glance strip (regular layout): Esc goes through the panel stack, a tap outside through the dashboard's scrim, the close button here. */
function ScenePop({ close }: { close: () => void }) {
  const root = useRef<HTMLElement>(null);
  useRestoreFocus();
  useFocusTrap(root); // the scrim covers the screen behind the popover
  useEffect(() => root.current?.focus(), []);
  return (
    <aside
      ref={root}
      className="scene-pop scene-sheet hud"
      role="dialog"
      aria-label="Scene and sky"
      tabIndex={-1}
    >
      <header className="csheet-head">
        <div className="csheet-title">
          <Eyebrow>View</Eyebrow>
          <span className="csheet-name">Scene and sky</span>
        </div>
        <button
          type="button"
          className="icon-btn csheet-close"
          aria-label="Close Scene and sky"
          onClick={close}
        >
          <XIcon size={18} />
        </button>
      </header>
      <div className="csheet-body">
        <SceneBody close={close} />
      </div>
    </aside>
  );
}

/**
 * The Scene popover: everything that changes how the house looks rather than what it shows: levels, surroundings, cut-away, tidy labels, cinema, then the sky (time of day, weather, wind,
 * season, holidays) and the compass. A popover under the glance strip on the regular layout; on the compact layouts a sheet like every panel (`HudPanel`: drag handle with a half and a full
 * detent in portrait, a side sheet in landscape, reports what it covers so the 3D view keeps the house in what is left). Layers are not here: they have their own pill.
 */
export default function ScenePopover() {
  const compact = useVp().vp !== 'regular';
  const close = () => useChromeUi.getState().setScene(false);
  if (!compact) return <ScenePop close={close} />;
  return (
    <HudPanel
      title="Scene and sky"
      className="sheet scene-sheet"
      onClose={close}
      detents={['half', 'full']}
      initial="half"
    >
      <div className="scene-body">
        <SceneBody close={close} />
      </div>
    </HudPanel>
  );
}
