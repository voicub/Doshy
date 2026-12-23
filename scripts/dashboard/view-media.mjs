// The media view: every player in one list, a player card for each one that is on, and the scenes and scripts to start something.
import { SCREEN, rows, stateNot, top } from './cards.mjs';
import { viewOf } from './view-shell.mjs';

// shown while the player is doing something: every other state hides it (the Doshy card's own visibility takes one text per condition, so one condition each)
const INACTIVE = ['off', 'unavailable', 'idle', 'standby'];
const MAX_PLAYERS = 6;

export function mediaView(home, { doshy, ha, section }) {
  if (!home.players.length) return null;
  const active = top(home.players, MAX_PLAYERS).flatMap((entity) => {
    const when = INACTIVE.map((state) => stateNot(entity, state));
    return [
      doshy('media', { entity, layout: 'full' }, { cols: 12, show: SCREEN.notPhone, when }),
      doshy('media', { entity, layout: 'compact' }, { cols: 12, show: SCREEN.phone, when }),
    ];
  });
  const actions = [...home.scenes, ...home.scripts];
  return viewOf('Media', 'media', 'mdi:play-box-multiple-outline', [
    section(
      'Players',
      'mdi:speaker-multiple',
      [
        ha('entities', { entities: home.players, show_header_toggle: false }, { cols: 12 }),
        ...active,
      ],
      { span: 2 },
    ),
    actions.length
      ? section('Play and set', 'mdi:play-circle-outline', [
          doshy('scenes', { entities: rows(actions), layout: 'chips' }, { cols: 12 }),
        ])
      : null,
  ]);
}
