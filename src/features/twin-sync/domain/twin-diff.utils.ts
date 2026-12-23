// The diff between the plan and Home Assistant: every check, the findings the owner silenced set aside, and the twin health score. Pure: states, registry and the clock
// come in as arguments, so a fixture of a 3 floor house is a test and 2000 entities are a benchmark.
import type { HAState } from '@/features/devices/domain/ha-state.model';
import { dayOf } from '@/features/maintenance/domain/maintenance-dates.utils';
import type { Plan } from '@/features/plans/domain/plan.model';
import { rackFindings } from '@/features/racks/domain/rack-twin.utils';
import { bindingFindings, duplicateFindings, movedFindings } from './twin-diff-bindings.utils';
import { classFindings } from './twin-diff-class.utils';
import { coverageFindings } from './twin-diff-coverage.utils';
import { fanFindings } from './twin-diff-fans.utils';
import { roomFindings } from './twin-diff-rooms.utils';
import { sensorFindings } from './twin-diff-sensors.utils';
import type {
  Category,
  Finding,
  FindingKind,
  Health,
  HealthPart,
  Severity,
  TwinReport,
} from './twin-finding.model';
import { buildContext } from './twin-index.utils';
import { isQuiet } from './twin-prefs.utils';
import type { HaRegistry } from './twin-registry.model';

export type DiffInput = {
  plan: Plan;
  states: Record<string, HAState>;
  registry: HaRegistry;
  /** ms since 1970. */
  now: number;
};

const SEVERITY_ORDER: Record<Severity, number> = { problem: 0, warning: 1, note: 2 };
const BAD_BINDING: FindingKind[] = [
  'missing-entity',
  'disabled-entity',
  'unavailable',
  'wrong-domain',
];
const BAD_SENSOR: FindingKind[] = ['stale-sensor', 'low-battery', 'offline'];

/** How much of the score each part is, in percent. A part with nothing to compare drops out and the others share its weight. */
export const WEIGHTS: Record<Category, number> = {
  bindings: 35,
  coverage: 25,
  rooms: 20,
  sensors: 20,
};
const LABELS: Record<Category, string> = {
  bindings: 'Links work',
  coverage: 'Devices on the plan',
  rooms: 'Rooms match areas',
  sensors: 'Sensors report',
};

const bySeverity = (a: Finding, b: Finding): number =>
  SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity] ||
  a.title.localeCompare(b.title) ||
  a.id.localeCompare(b.id);

function part(
  id: Category,
  good: number,
  total: number,
  text: (g: number, t: number) => string,
): HealthPart | null {
  if (total <= 0) return null;
  const g = Math.max(0, Math.min(total, good));
  return {
    id,
    label: LABELS[id],
    ratio: g / total,
    weight: WEIGHTS[id],
    good: g,
    total,
    text: text(g, total),
  };
}

const plural = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;

/** The score and its explanation, from the counts the checks produced. null score when there is nothing to compare. */
export function healthOf(parts: (HealthPart | null)[]): Health {
  const live = parts.filter((p): p is HealthPart => p !== null);
  const sum = live.reduce((n, p) => n + p.weight, 0);
  if (!sum) return { score: null, headline: 'Nothing to compare yet', parts: [] };
  const score = Math.round((live.reduce((n, p) => n + p.ratio * p.weight, 0) / sum) * 100);
  const headline =
    score >= 90
      ? 'The plan matches your home'
      : score >= 70
        ? 'Mostly in sync with Home Assistant'
        : score >= 40
          ? 'Some things need attention'
          : 'The plan has drifted from your home';
  return { score, headline, parts: live };
}

export function diffPlan(input: DiffInput): TwinReport {
  const empty = Object.keys(input.states).length === 0;
  if (empty) return { findings: [], quiet: [], health: healthOf([]) };
  const today = dayOf(input.now);
  const ctx = buildContext({ ...input, today });

  const bindings = bindingFindings(ctx);
  const dup = duplicateFindings(ctx);
  const moved = movedFindings(ctx);
  const coverage = coverageFindings(ctx);
  const rooms = roomFindings(ctx);
  const sensors = sensorFindings(ctx);
  const classes = classFindings(ctx);
  const fans = fanFindings(ctx);

  const all = [
    ...bindings,
    ...classes,
    ...fans,
    ...rackFindings(ctx),
    ...dup,
    ...rooms.findings,
    ...moved,
    ...coverage.findings,
    ...sensors.findings,
  ];
  const findings: Finding[] = [];
  const quiet: Finding[] = [];
  for (const f of all) (isQuiet(input.plan.twin, f.id, today) ? quiet : findings).push(f);
  findings.sort(bySeverity);
  quiet.sort(bySeverity);

  const active = (kinds: FindingKind[]) =>
    new Set(findings.filter((f) => kinds.includes(f.kind) && f.entity).map((f) => f.entity));
  const boundTotal = ctx.boundEntities.size;
  const badBound = [...active(BAD_BINDING)].filter((e) => e && ctx.boundEntities.has(e)).length;
  const unplaced = findings.filter((f) => f.kind === 'unplaced-entity').length;
  const roomGaps = findings.filter((f) => f.kind === 'room-no-area').length;
  const areaGaps = findings.filter((f) => f.kind === 'area-no-room').length;
  const sensorsBad = [...active(BAD_SENSOR)].filter((e) => e && sensors.watched.has(e)).length;

  const health = healthOf([
    part('bindings', boundTotal - badBound, boundTotal, (g, t) =>
      g === t
        ? `All ${plural(t, 'link', 'links')} to Home Assistant work`
        : `${g} of ${plural(t, 'link', 'links')} to Home Assistant work`,
    ),
    part('coverage', coverage.total - unplaced, coverage.total, (g, t) =>
      g === t
        ? `All ${plural(t, 'device', 'devices')} are on the plan`
        : `${g} of ${plural(t, 'device', 'devices')} are on the plan`,
    ),
    part(
      'rooms',
      rooms.rooms + rooms.areas - roomGaps - areaGaps,
      rooms.rooms + rooms.areas,
      (g, t) => (g === t ? 'Every room matches an area' : `${g} of ${t} rooms and areas match`),
    ),
    part('sensors', sensors.watched.size - sensorsBad, sensors.watched.size, (g, t) =>
      g === t
        ? `All ${plural(t, 'sensor', 'sensors')} report`
        : `${g} of ${plural(t, 'sensor', 'sensors')} report on time`,
    ),
  ]);
  return { findings, quiet, health };
}
