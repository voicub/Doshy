// The ONE place the native Lovelace cards touch the health feature: the pure contract that the Health panel in the app shares (metric table, discovery, summary, trend, units,
// privacy). Everything else in src/features/lovelace imports health from here (test/features/lovelace/domain/look.adapter.test.ts fails when another file reaches into
// features/health), and only the pure `domain` files of health are named here, so the card bundle never pulls a store, a service or a framework. Types and re-exports only.
export {
  METRIC_IDS,
  type BaseUnit,
  type Confidence,
  type HealthDiscovery,
  type HealthGoals,
  type HealthOverrides,
  type HealthRegistry,
  type HealthStates,
  type MetricDef,
  type MetricGroup,
  type MetricId,
  type MetricKind,
  type MetricMatch,
  type PersonHealth,
  type PersonRef,
  type UnitSystem,
} from '@/features/health/domain/health.model';
export {
  ACTIVITY_WORDS,
  HEALTH_FOOTNOTE,
  METRICS,
  METRIC_BY_ID,
  RING_METRICS,
  type ActivityWord,
} from '@/features/health/domain/health-metrics.constants';
export {
  discoverHealth,
  missingMetrics,
  peopleIn,
} from '@/features/health/domain/health-discovery.utils';
export {
  dayStart,
  summarise,
  type HealthSummary,
  type MetricReading,
  type Ring,
  type SleepNight,
} from '@/features/health/domain/health-summary.utils';
export {
  formatAge,
  formatMinutes,
  formatNumber,
  formatReading,
  formatShort,
} from '@/features/health/domain/health-format.utils';
export { display, toBase } from '@/features/health/domain/health-units.utils';
export {
  dailyBuckets,
  dailyMode,
  goalStreak,
  windowStats,
  type DayBucket,
  type NumericLike,
} from '@/features/health/domain/health-trend.utils';
export { MASK } from '@/features/health/domain/health-privacy.utils';
