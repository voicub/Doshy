import type { AssistReply } from '@/features/assist/domain/assist.utils';

/** An Assist answer: "Done" for a request that did something, with the given fields changed. */
export const makeReply = (over: Partial<AssistReply> = {}): AssistReply => ({
  kind: 'done',
  speech: 'Done',
  success: [{ name: 'Hall', type: 'entity', id: 'light.hall' }],
  failed: [],
  followUp: false,
  ...over,
});

/** What Home Assistant's `conversation/process` answers for `makeReply()`. */
export const HA_ANSWER = {
  response: {
    response_type: 'action_done',
    speech: { plain: { speech: 'Done' } },
    data: { success: [{ name: 'Hall', type: 'entity', id: 'light.hall' }] },
  },
  conversation_id: 'next',
};
