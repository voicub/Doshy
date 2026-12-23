// The security view: the alarm, doors and windows (a timeline on wide screens, a plain list on a phone), leaks, the cameras (on demand, never live), the log and the locks.
import { SCREEN, rows, top } from './cards.mjs';
import { viewOf } from './view-shell.mjs';

const LIVE_NOTE = 'A tap on a camera opens its live view. Cameras stay still until then.';

function openings(home, { doshy, ha, section }) {
  const watched = [...home.doors, ...home.presence];
  if (!watched.length && !home.leaks.length) return null;
  const alerts = home.leaks.map((entity) => ({
    entity,
    value: 'on',
    message: 'Water detected: {{ name }}',
    severity: 'critical',
  }));
  const ticker = doshy(
    'ticker',
    {
      entities: [...home.doors, ...home.leaks, ...home.batteries],
      check_open: true,
      open_minutes: 15,
      alerts,
      sort: 'severity',
    },
    { cols: 12 },
  );
  return section(
    'Doors and windows',
    'mdi:door-open',
    [
      ticker,
      home.doors.length
        ? doshy(
            'timeline',
            { entities: rows(home.doors), period: 'day' },
            { cols: 12, show: SCREEN.notPhone },
          )
        : null,
      home.presence.length
        ? doshy(
            'timeline',
            { entities: rows(home.presence), period: '6h' },
            { cols: 12, show: SCREEN.notPhone },
          )
        : null,
      watched.length
        ? ha(
            'glance',
            { entities: watched, show_state: true, columns: 3 },
            { cols: 12, show: SCREEN.phone },
          )
        : null,
      ...home.leaks.map((entity) => ha('tile', { entity }, { cols: 6 })),
    ],
    { span: 2 },
  );
}

function cameras(home, { ha, section }) {
  if (!home.cameras.length) return null;
  const pictures = home.cameras.map((entity) =>
    ha(
      'picture-entity',
      {
        entity,
        camera_view: 'auto',
        show_state: false,
        show_name: true,
        tap_action: { action: 'more-info' },
      },
      { cols: 6 },
    ),
  );
  return section(
    'Cameras',
    'mdi:cctv',
    [ha('markdown', { content: LIVE_NOTE }, { cols: 12 }), ...pictures],
    { span: 2 },
  );
}

function log(home, { ha, section }) {
  const ids = [...home.doors, ...home.leaks, ...(home.alarm ? [home.alarm] : []), ...home.persons];
  if (!ids.length) return null;
  return section('Log', 'mdi:history', [
    ha('logbook', { target: { entity_id: ids }, hours_to_show: 24 }, { cols: 12 }),
  ]);
}

export function securityView(home, c) {
  const { ha, section } = c;
  return viewOf('Security', 'security', 'mdi:shield-home-outline', [
    home.alarm
      ? section('Alarm', 'mdi:shield-lock-outline', [
          ha(
            'alarm-panel',
            { entity: home.alarm, states: ['arm_home', 'arm_away', 'arm_night'] },
            { cols: 12 },
          ),
        ])
      : null,
    openings(home, c),
    cameras(home, c),
    home.locks.length
      ? section(
          'Locks',
          'mdi:lock-outline',
          top(home.locks, 12).map((entity) => ha('tile', { entity }, { cols: 6 })),
        )
      : null,
    log(home, c),
  ]);
}
