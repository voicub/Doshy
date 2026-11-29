'use client';
import { CheckIcon } from '@phosphor-icons/react';
import type { ComponentType } from 'react';
import type { Understood } from '@/features/commands/application/use-ask';
import type { Reply } from '@/features/commands/domain/command-parse.utils';
import { useStore } from '@/features/plans/application/plans.store';
import './ask-result.css';

/** What the shell shows under the box's own answer (the Assist hand-off): it gets the text and what the box made of it. */
export type AskAssist = ComponentType<{ text: string; reply: Reply | null }>;

const nameOf = (entity: string) =>
  useStore.getState().states[entity]?.attributes.friendly_name ?? entity;

/** The box's answer under the text field: what it understood with a Confirm button, the answer to a question, a question back, or why not. */
function LocalAskResult({
  ask,
  onExample,
  onDone,
}: {
  ask: Understood;
  onExample: (text: string) => void;
  onDone: () => void;
}) {
  const { reply, setPick, confirm, examples } = ask;
  if (!reply) {
    return (
      <div className="cbx" aria-live="polite">
        <p className="cbx-help">
          Type what you want in plain words. I will say what I understood and wait for your OK
          before changing anything.
        </p>
        <div className="eb-chips" role="group" aria-label="Examples">
          {examples.map((e) => (
            <button key={e} type="button" className="eb-chip cbx-ex" onClick={() => onExample(e)}>
              {e}
            </button>
          ))}
        </div>
      </div>
    );
  }
  if (reply.kind === 'run') {
    const names = reply.entities.map(nameOf);
    return (
      <div className="cbx" aria-live="polite">
        <span className="label">I understood</span>
        <p className="cbx-said">{reply.summary}</p>
        <p className="cbx-list">
          {names.length > 8
            ? `${names.slice(0, 8).join(', ')} and ${names.length - 8} more`
            : names.join(', ')}
        </p>
        <div className="cbx-actions">
          <button type="button" className="btn primary" onClick={() => confirm() && onDone()}>
            <CheckIcon size={14} /> Confirm
          </button>
          <span className="cbx-key" aria-hidden>
            ENTER
          </span>
        </div>
      </div>
    );
  }
  if (reply.kind === 'answer')
    return (
      <div className="cbx" role="status">
        <span className="label">Answer</span>
        <p className="cbx-said">{reply.text}</p>
      </div>
    );
  if (reply.kind === 'ask') {
    return (
      <div className="cbx" role="group" aria-label={reply.question}>
        <p className="cbx-said">{reply.question}</p>
        <div className="eb-chips">
          {reply.options.map((o) => (
            <button
              key={o.label}
              type="button"
              className="eb-chip cbx-ex"
              onClick={() => setPick(o.pick)}
            >
              {o.label}
            </button>
          ))}
        </div>
      </div>
    );
  }
  return (
    <div className="cbx" role="status">
      <p className="cbx-no">{reply.message}</p>
    </div>
  );
}

export function AskResult({
  ask,
  onExample,
  onDone,
  Assist,
}: {
  ask: Understood;
  onExample: (text: string) => void;
  onDone: () => void;
  Assist?: AskAssist;
}) {
  return (
    <>
      <LocalAskResult ask={ask} onExample={onExample} onDone={onDone} />
      {Assist && <Assist text={ask.text} reply={ask.reply} />}
    </>
  );
}
