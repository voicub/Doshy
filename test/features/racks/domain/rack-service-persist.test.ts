import { describe, expect, it } from 'vitest';
import { guestPlan } from '@/features/guests/domain/guest-plan.utils';
import { withDesign } from '@/features/plans/domain/design-fields.utils';
import { migratePlanState } from '@/features/plans/domain/plan-persist.utils';
import { STARTER_VERSION } from '@/features/plans/domain/starter-plan.utils';
import type { Item, Plan } from '@/features/plans/domain/plan.model';
import { cleanServices, withRacks } from '@/features/racks/domain/rack-sanitize.utils';
import {
  MAX_LABEL,
  MAX_SERVICES,
  MAX_SERVICE_ENTITIES,
  MAX_SERVICE_NOTE,
  type ServiceSpec,
} from '@/features/racks/domain/rack.model';
import { emptyPlan, gearItem, rackItem } from './rack-core.fixture';

const SERVICES: ServiceSpec[] = [
  { label: 'Plex', kind: 'app', entity: 'sensor.plex_status', entities: ['sensor.plex_cpu'] },
  { label: 'Pi-hole', kind: 'container', note: 'DNS' },
];

const mounted = (services: unknown): Plan =>
  emptyPlan([
    rackItem('r'),
    gearItem('g', 'rg_server_1u', { rack: 'r', u: 1 }, { services } as Partial<Item>),
  ]);

describe('cleanServices', () => {
  it('keeps valid services and drops the field when none is left', () => {
    expect(cleanServices(SERVICES)).toEqual(SERVICES);
    expect(cleanServices([])).toBeUndefined();
    expect(cleanServices('nope')).toBeUndefined();
    expect(cleanServices([{ label: '', kind: 'vm' }, 3, null])).toBeUndefined();
  });

  it('is bounded: 24 services, a label once (any case), short text, 6 readings', () => {
    const many = Array.from({ length: MAX_SERVICES + 5 }, (_, i) => ({
      label: `s${i}`,
      kind: 'vm',
    }));
    expect(cleanServices(many)).toHaveLength(MAX_SERVICES);
    expect(
      cleanServices([
        { label: 'Plex', kind: 'vm' },
        { label: 'PLEX', kind: 'app' },
      ]),
    ).toHaveLength(1);
    const long = cleanServices([
      {
        label: 'x'.repeat(MAX_LABEL + 20),
        kind: 'vm',
        note: 'n'.repeat(MAX_SERVICE_NOTE + 20),
        entities: Array.from({ length: 10 }, (_, i) => `sensor.r${i}`),
      },
    ])![0];
    expect(long.label.length).toBeLessThanOrEqual(MAX_LABEL);
    expect(long.note!.length).toBeLessThanOrEqual(MAX_SERVICE_NOTE);
    expect(long.entities).toHaveLength(MAX_SERVICE_ENTITIES);
  });

  it('turns an unknown kind into a service', () => {
    expect(cleanServices([{ label: 'X', kind: 'bogus' }])?.[0].kind).toBe('service');
  });
});

describe('persistence', () => {
  it('withDesign and migratePlanState keep the services of a mounted device', () => {
    const plan = mounted(SERVICES);
    expect(withDesign(plan).items[1].services).toEqual(SERVICES);
    const migrated = migratePlanState({ plan }, STARTER_VERSION);
    expect(migrated.plan?.items.find((i) => i.id === 'g')?.services).toEqual(SERVICES);
  });

  it('survives a JSON round trip', () => {
    const again = withRacks(JSON.parse(JSON.stringify(withRacks(mounted(SERVICES)))) as Plan);
    expect(again.items[1].services).toEqual(SERVICES);
  });

  it('repairs a damaged list', () => {
    const fixed = withRacks(
      mounted([{ label: 'Ok', kind: 'vm' }, { label: 'Ok', kind: 'app' }, 7]),
    );
    expect(fixed.items[1].services).toEqual([{ label: 'Ok', kind: 'vm' }]);
  });

  it('a piece that is not equipment loses them', () => {
    const plan = withRacks(emptyPlan([rackItem('r', undefined, 2, 3, 0, { services: SERVICES })]));
    expect(plan.items[0].services).toBeUndefined();
  });
});

describe('guest links', () => {
  it('never carry the services', () => {
    const { plan } = guestPlan(mounted(SERVICES), { location: false, live: true });
    expect(JSON.stringify(plan)).not.toMatch(/Plex|Pi-hole|plex_status/);
    expect(plan.items[1].services).toBeUndefined();
  });
});
