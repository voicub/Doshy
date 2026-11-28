import type {
  HomePatchInput,
  HomesAnswer,
  Home,
  NewHomeInput,
  TestHomeInput,
  TestResult,
} from './homes.model';

/**
 * The browser's way to the homes (the Homes manager, docs/multi-home.md): typed calls to /api/db/connections. A refusal or an unreachable server is a `HomesError`
 * (`status` 0 = offline) carrying the plain sentence to show.
 */
export interface IHomesClient {
  list(): Promise<HomesAnswer>;
  add(input: NewHomeInput): Promise<{ home: Home }>;
  patch(id: string, patch: HomePatchInput): Promise<{ home: Home }>;
  /** `movePlans`: the plans that show this home show the main home instead (otherwise the server refuses while any do). */
  remove(id: string, movePlans: boolean): Promise<{ ok: true }>;
  test(input: TestHomeInput): Promise<TestResult>;
}
