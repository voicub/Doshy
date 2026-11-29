import type { Alert } from '@/features/alerts/domain/alerts.utils';

export const makeAlert = (overrides: Partial<Alert> = {}): Alert => ({
  id: 'leak:binary_sensor.kitchen_leak',
  kind: 'leak',
  severity: 'critical',
  entity: 'binary_sensor.kitchen_leak',
  name: 'Kitchen leak',
  since: 1_000,
  title: 'Water leak',
  message: 'Kitchen leak: water detected',
  ...overrides,
});
