'use client';
import { useAssistSettings } from '@/features/assist/application/assist.store';
import { offersAssist } from '@/features/assist/domain/assist.utils';
import { CommandAssist } from '@/features/assist/presentation/command-assist';
import type { Reply } from '@/features/commands/domain/command-parse.utils';

/** The Assist hand-off under the command box's own answer: the command box (commands) does not know the assist feature, the shell joins them. */
export function AskAssist({ text, reply }: { text: string; reply: Reply | null }) {
  const mode = useAssistSettings((s) => s.handoff);
  return <CommandAssist text={text} eligible={offersAssist(reply, mode, text)} />;
}
