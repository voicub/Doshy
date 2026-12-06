'use client';
import { errorWords } from '@/features/assist/domain/assist.utils';
import { useAssistConversation } from '@/features/assist/application/use-assist-conversation';

/** Explicit hand-off only: the local parser has already declined this sentence. Enter never invokes this button. */
export function CommandAssist({ text, eligible }: { text: string; eligible: boolean }) {
  const {
    settings,
    active,
    agents,
    turns,
    problem,
    busy,
    consent,
    setConsent,
    ask,
    cancel,
    chooseAgent,
    reset,
  } = useAssistConversation(text, eligible);
  if (!active && !busy && !turns.length) return null;
  return (
    <section className="cbx" aria-label="Home Assistant Assist">
      {active && (
        <>
          <p className="hint">
            Home Assistant will carry this out right away and can control whatever your Assist
            settings expose.
          </p>
          {!settings.explained && (
            <label className="hint">
              <input
                type="checkbox"
                checked={consent}
                onChange={(e) => setConsent(e.target.checked)}
              />{' '}
              I understand Assist executes immediately, without another confirmation.
            </label>
          )}
          <label className="hint">
            Conversation agent{' '}
            <select
              aria-label="Conversation agent"
              value={settings.agentId}
              disabled={busy}
              onChange={(e) => chooseAgent(e.target.value)}
            >
              <option value="">Home Assistant default</option>
              {settings.agentId && !agents.some((a) => a.id === settings.agentId) && (
                <option value={settings.agentId}>{settings.agentId} (unavailable)</option>
              )}
              {agents.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            className="btn primary"
            disabled={busy || (!settings.explained && !consent)}
            onClick={() => void ask()}
          >
            {problem ? 'Try again' : 'Ask Home Assistant Assist'}
          </button>
        </>
      )}
      {busy && (
        <div role="status">
          Assist is working...{' '}
          <button type="button" className="btn" onClick={cancel}>
            Cancel
          </button>
        </div>
      )}
      {problem && (
        <p role="alert" className="hint">
          {problem}
        </p>
      )}
      {!!turns.length && (
        <>
          <div role="log" aria-label="Assist conversation">
            {turns.map((turn, i) => (
              <div key={i}>
                <small>{turn.said}</small>
                <p>
                  {turn.reply.speech ||
                    (turn.reply.kind === 'done'
                      ? 'Home Assistant completed the request.'
                      : 'Assist did not provide a spoken answer.')}
                </p>
                {turn.reply.kind === 'error' && <p role="alert">{errorWords(turn.reply.code)}</p>}
                {!!turn.reply.failed.length && (
                  <p>Could not change: {turn.reply.failed.map((t) => t.name).join(', ')}</p>
                )}
              </div>
            ))}
          </div>
          <button type="button" className="btn" disabled={busy} onClick={reset}>
            Reset conversation
          </button>
        </>
      )}
    </section>
  );
}
