import type { Home, HomesAnswer } from '@/features/homes/domain/homes.model';

export const makeHome = (over: Partial<Home> = {}): Home => ({
  id: 'abc123def',
  name: 'Holiday house',
  url: 'http://192.168.7.5:8123',
  hint: 'a1b2',
  createdAt: 1_700_000_000_000,
  lastOkAt: null,
  lastError: null,
  needsToken: false,
  plans: 0,
  ...over,
});

export const makeHomesAnswer = (over: Partial<HomesAnswer> = {}): HomesAnswer => ({
  main: { name: 'Main home', configured: true },
  homes: [],
  locked: null,
  ...over,
});
