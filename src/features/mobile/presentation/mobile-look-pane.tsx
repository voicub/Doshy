'use client';
import { useCallback } from 'react';
import type { MobileDashboard } from '@/features/mobile/domain/mobile-dashboard.model';
import type { Draft } from '@/features/mobile/domain/mobile-history.utils';
import type { LookSection, MobileLook } from '@/features/mobile/domain/mobile-look.model';
import { resetLookPart } from '@/features/mobile/domain/mobile-look-edit.utils';
import { useLookCtl } from '@/features/mobile/application/use-look-ctl';
import { MobileLookCards, MobileLookShape } from './mobile-look-card';
import MobileLookBackground from './mobile-look-background';
import MobileLookColors from './mobile-look-colors';
import { MobileLookHero, MobileLookNav } from './mobile-look-nav';
import MobileLookPresets from './mobile-look-presets';
import MobileLookSection from './mobile-look-section';
import MobileLookShare from './mobile-look-share';
import { MobileLookEffects, MobileLookType } from './mobile-look-type';
import './mobile-look-pane.css';

const count = (look: MobileLook | undefined, ...sections: LookSection[]): number =>
  sections.reduce((n, s) => n + Object.keys(look?.[s] ?? {}).length, 0);

/**
 * The Look studio: the whole personality of a dashboard in plain words. A strip of ready-made looks first (one tap), "Surprise me" and "Mix", then folds for colours,
 * background, cards, shape, text, effects, tabs and header, and a way to copy a look to another dashboard. Every control writes the saved look through `onChange`
 * (one undo step each) and the phone preview follows it live. Also used as the Look sheet of the in-place editor.
 */
export default function MobileLookPane({
  dashboard,
  onChange,
}: {
  dashboard: Pick<MobileDashboard, 'look' | 'style'>;
  onChange: (patch: Partial<Draft>) => void;
}) {
  const { look, style } = dashboard;
  const setLook = useCallback((next: MobileLook) => onChange({ look: next }), [onChange]);
  const ctl = useLookCtl(look, style, setLook);
  const reset =
    (...sections: LookSection[]) =>
    () => {
      let next: MobileLook = { ...look, preset: ctl.spec.preset };
      for (const section of sections) next = resetLookPart(next, section);
      if (sections.includes('background')) delete next.photo;
      ctl.set(next);
    };
  return (
    <div className="mc-settings ml-pane">
      <MobileLookPresets ctl={ctl} style={style} />
      <MobileLookSection
        title="Colours"
        hint="Accent, text and the page colours."
        open
        changed={count(look, 'palette')}
        onReset={reset('palette')}
      >
        <MobileLookColors ctl={ctl} />
      </MobileLookSection>
      <MobileLookSection
        title="Background"
        hint="Aurora, mesh, grid, stars or your own picture."
        changed={count(look, 'background') + (look?.photo ? 1 : 0)}
        onReset={reset('background')}
      >
        <MobileLookBackground ctl={ctl} style={style} />
      </MobileLookSection>
      <MobileLookSection
        title="Cards"
        hint="Glass, neon, solid and more."
        changed={count(look, 'card')}
        onReset={reset('card')}
      >
        <MobileLookCards ctl={ctl} style={style} />
      </MobileLookSection>
      <MobileLookSection
        title="Corners"
        hint="How round or sharp everything is."
        changed={count(look, 'shape')}
        onReset={reset('shape')}
      >
        <MobileLookShape ctl={ctl} />
      </MobileLookSection>
      <MobileLookSection
        title="Text"
        hint="Font, size and numbers."
        changed={count(look, 'type')}
        onReset={reset('type')}
      >
        <MobileLookType ctl={ctl} />
      </MobileLookSection>
      <MobileLookSection
        title="Effects and icons"
        hint="Glow, grain, scanlines, icon style."
        changed={count(look, 'fx', 'icons')}
        onReset={reset('fx', 'icons')}
      >
        <MobileLookEffects ctl={ctl} />
      </MobileLookSection>
      <MobileLookSection
        title="Tabs"
        hint="Dock, pill, bar, side rail or top tabs."
        changed={count(look, 'nav')}
        onReset={reset('nav')}
      >
        <MobileLookNav ctl={ctl} />
      </MobileLookSection>
      <MobileLookSection
        title="Header"
        hint="The greeting at the top of the page."
        changed={count(look, 'hero')}
        onReset={reset('hero')}
      >
        <MobileLookHero ctl={ctl} />
      </MobileLookSection>
      <MobileLookSection title="Copy or paste a look" hint="Move a look to another dashboard.">
        <MobileLookShare ctl={ctl} />
      </MobileLookSection>
    </div>
  );
}
