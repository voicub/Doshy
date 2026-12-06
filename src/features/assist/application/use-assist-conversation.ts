'use client';
import { useEffect, useRef, useState } from 'react';
import { getInjection } from '@/core/di/container';
import '@/features/assist/domain/assist.module';
import { plainError } from '@/core/utils/plain-error.utils';
import { currentHome, onHomeChange } from '@/core/services/home-assistant/ha-home.utils';
import { useAssistSettings } from '@/features/assist/application/assist.store';
import { watchAssistChanges } from './assist-watch.utils';
import type { IAssistClient } from '@/features/assist/domain/assist.repository.interface';
import { ASSIST_TYPES } from '@/features/assist/domain/assist.types';
import {
  ASSIST_TIMEOUT_MS,
  conversationFor,
  nextConversation,
  withTurn,
  type AssistAgent,
  type Conversation,
  type Turn,
} from '@/features/assist/domain/assist.utils';
import type { IVoiceService } from '@/features/assist/domain/voice.service.interface';
import { useStore } from '@/features/plans/application/plans.store';

const STOPPED =
  'Stopped waiting. Home Assistant may already have carried this out; check its state before asking again.';

/**
 * The hand-off of one sentence to Home Assistant's Assist: the agent list, the one-time consent, the conversation that continues across sentences, the 60 s wait with Cancel
 * and the observation of what changed. Explicit only: `ask` runs when the person taps, never from Enter. Changing home cancels a pending request and hides its answer.
 */
export function useAssistConversation(text: string, eligible: boolean) {
  const settings = useAssistSettings();
  const [agents, setAgents] = useState<AssistAgent[]>([]);
  const [language, setLanguage] = useState<string>();
  const [turns, setTurns] = useState<Turn[]>([]);
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  const [consent, setConsent] = useState(false);
  const conversation = useRef<Conversation | null>(null);
  const pending = useRef<AbortController | null>(null);
  const active = eligible && settings.handoff === 'ask';
  useEffect(() => {
    return onHomeChange(() => {
      pending.current?.abort();
      conversation.current = null;
      setTurns([]);
      setAgents([]);
      setLanguage(undefined);
      setBusy(false);
      setConsent(false);
    });
  }, []);
  useEffect(() => () => pending.current?.abort(), []);
  useEffect(() => {
    if (!active) return;
    const controller = new AbortController();
    void getInjection<IAssistClient>(ASSIST_TYPES.Client)
      .agents(controller.signal)
      .then((list) => {
        setAgents(list.agents);
        setLanguage(list.language);
      })
      .catch((e: unknown) => {
        if (!controller.signal.aborted)
          setProblem(
            plainError(e instanceof Error ? e.message : '', 'Assist agent list is unavailable.'),
          );
      });
    return () => controller.abort();
  }, [active]);

  const reset = () => {
    conversation.current = null;
    setTurns([]);
  };
  const ask = async () => {
    if (!active || busy || (!settings.explained && !consent)) return;
    settings.patch({ explained: true });
    const controller = new AbortController();
    pending.current = controller;
    setBusy(true);
    setProblem('');
    const home = currentHome();
    const before = useStore.getState().states;
    const timer = setTimeout(() => controller.abort(), ASSIST_TIMEOUT_MS);
    try {
      const conversationId = conversationFor(conversation.current, settings.agentId, Date.now());
      const reply = await getInjection<IAssistClient>(ASSIST_TYPES.Client).ask(
        {
          text,
          ...(settings.agentId ? { agentId: settings.agentId } : {}),
          ...(conversationId ? { conversationId } : {}),
          ...(language ? { language } : {}),
        },
        controller.signal,
      );
      if (controller.signal.aborted || currentHome() !== home) return;
      conversation.current = nextConversation(reply, settings.agentId, Date.now());
      setTurns((old) => withTurn(old, { said: text, reply }));
      if (settings.speak && reply.speech)
        getInjection<IVoiceService>(ASSIST_TYPES.Voice).speak(reply.speech);
      watchAssistChanges(home, before);
    } catch (e) {
      if (currentHome() === home)
        setProblem(
          controller.signal.aborted
            ? STOPPED
            : plainError(e instanceof Error ? e.message : '', 'Assist could not answer.'),
        );
    } finally {
      clearTimeout(timer);
      if (pending.current === controller) {
        pending.current = null;
        setBusy(false);
      }
    }
  };
  const chooseAgent = (agentId: string) => {
    settings.patch({ agentId });
    reset();
  };
  const resetAll = () => {
    reset();
    setProblem('');
  };
  return {
    settings,
    active,
    agents,
    turns,
    problem,
    busy,
    consent,
    setConsent,
    ask,
    cancel: () => pending.current?.abort(),
    chooseAgent,
    reset: resetAll,
  };
}
