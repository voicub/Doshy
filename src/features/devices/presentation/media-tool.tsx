'use client';
// Registers the Media tool in the tool registry (Tools sheet, mode bar pins, command palette); imported once by src/app/_shell/tools.registry.ts.
// Its icon is the equaliser, which bounces while a player plays.
import { useStore } from '@/features/plans/application/plans.store';
import { selectStates } from '@/features/devices/domain/states-merge.utils';
import { useMediaUi } from '@/features/devices/application/media-ui.store';
import { registerTool } from '@/features/tools/application/tool-registry.store';
import { Equaliser } from './media-bits';

const anyMediaPlaying = selectStates((states) =>
  Object.values(states).some(
    (e) =>
      e.entity_id.startsWith('media_player.') && (e.state === 'playing' || e.state === 'buffering'),
  ),
);

function MediaIcon({ size = 20 }: { size?: number }) {
  return <Equaliser playing={useStore(anyMediaPlaying)} size={size} />;
}

registerTool({
  id: 'media',
  label: 'Media',
  hint: 'Players, volume and what is playing',
  keywords: 'music speakers player',
  icon: MediaIcon,
  group: 'home',
  modes: ['live'],
  hotkey: 'M',
  run: (how) => (how === 'open' ? useMediaUi.getState().show() : useMediaUi.getState().toggle()),
  useActive: () => useMediaUi((s) => s.open),
});
