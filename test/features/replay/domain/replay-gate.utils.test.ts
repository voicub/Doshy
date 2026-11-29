import assert from 'node:assert/strict';
import { afterEach, test } from 'vitest';
import {
  REPLAY_OFF,
  assertLive,
  isReplaying,
  rememberPoll,
  setReplaying,
  takeLatestPoll,
} from '@/features/replay/domain/replay-gate.utils';

afterEach(() => setReplaying(false));

test('the gate flag and the parked poll', () => {
  assert.equal(isReplaying(), false);
  assert.doesNotThrow(assertLive);
  setReplaying(true);
  assert.equal(isReplaying(), true);
  assert.throws(assertLive, { message: REPLAY_OFF });
  const list = [{ entity_id: 'light.a', state: 'on', attributes: {} }];
  rememberPoll([{ entity_id: 'light.a', state: 'off', attributes: {} }]);
  rememberPoll(list);
  assert.equal(takeLatestPoll(), list, 'the newest poll');
  assert.equal(takeLatestPoll(), null, 'handed over once');
});
