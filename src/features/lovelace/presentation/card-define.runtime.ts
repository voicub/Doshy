import type { CardSpec } from '@/features/lovelace/domain/lovelace-spec.model';

// Registering a card: the custom element (once, never twice) and its entry in `window.customCards`, which is what puts it in Home Assistant's card picker with a preview.

type CustomCardEntry = { type: string; name: string; description: string; preview: boolean; documentationURL?: string };
declare global {
  interface Window {
    customCards?: CustomCardEntry[];
  }
}

const DOCS = 'https://github.com/voicub/Doshy/blob/main/docs/lovelace-cards.md';

export function defineCard(ctor: CustomElementConstructor & { spec: CardSpec }): void {
  const { spec } = ctor;
  if (!customElements.get(spec.type)) customElements.define(spec.type, ctor);
  window.customCards = window.customCards ?? [];
  if (!window.customCards.some((c) => c.type === spec.type))
    window.customCards.push({ type: spec.type, name: spec.name, description: spec.description, preview: true, documentationURL: `${DOCS}#${spec.type}` });
}
