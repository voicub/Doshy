'use client';
import { useMemo, useState } from 'react';
import { useCommandContext } from '@/features/commands/application/use-command-context';
import {
  parseCommand,
  type Pick,
  type Reply,
} from '@/features/commands/domain/command-parse.utils';
import { runSteps } from '@/features/scenes/application/scenes-run.store';

export type Understood = {
  text: string;
  reply: Reply | null;
  setPick: (p: Pick | undefined) => void;
  /** Run what was understood (only a thing to do: a question has already been answered). Says whether it did. */
  confirm: () => boolean;
  /** A few things to try, made from this home's own rooms and scenes. */
  examples: string[];
};

/** What the box makes of `q`, live as it is typed. */
export function useAsk(q: string): Understood {
  const ctx = useCommandContext();
  const [asked, setAsked] = useState<{ q: string; pick: Pick } | null>(null);
  // an answer to "which room?" belongs to the text it was given for
  const pick = asked && asked.q === q ? asked.pick : undefined;
  const reply = useMemo(() => (q.trim() ? parseCommand(q, ctx, pick) : null), [q, ctx, pick]);
  const confirm = () => {
    if (reply?.kind !== 'run') return false;
    void runSteps(reply.scene ?? reply.summary, reply.steps, !reply.scene);
    return true;
  };
  const examples = useMemo(() => {
    const light = ctx.devices.find((d) => d.kind === 'light');
    const warm = ctx.devices.find((d) => d.kind === 'climate');
    const win = ctx.contacts.find((c) => c.kind === 'window');
    return [
      ...(light ? [`Turn off the lights in ${light.room}`] : []),
      ...(ctx.devices.some((d) => d.kind === 'cover') ? ['Close all curtains'] : []),
      ...(ctx.scenes[0] ? [`Run ${ctx.scenes[0].name}`] : []),
      ...(warm ? [`Set ${warm.room} to 21`] : []),
      ...(win ? [`Is the ${win.room} window open?`] : []),
    ];
  }, [ctx]);
  return {
    text: q,
    reply,
    setPick: (p) => setAsked(p ? { q, pick: p } : null),
    confirm,
    examples,
  };
}
