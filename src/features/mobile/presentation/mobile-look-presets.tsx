'use client';
import { ArrowCounterClockwiseIcon, MagicWandIcon, ShuffleIcon } from '@phosphor-icons/react';
import { useState } from 'react';
import type { MobileStyle } from '@/features/mobile/domain/mobile-dashboard.model';
import type { LookPresetId } from '@/features/mobile/domain/mobile-look.model';
import { overrideCount, withPreset } from '@/features/mobile/domain/mobile-look-edit.utils';
import { mixLooks, randomLook } from '@/features/mobile/domain/mobile-look-make.utils';
import { LOOK_PRESETS, lookPreset } from '@/features/mobile/domain/mobile-look-presets.utils';
import { useAppScheme } from '@/features/mobile/application/use-app-scheme';
import type { LookCtl } from '@/features/mobile/application/use-look-ctl';
import MobileLookMini from './mobile-look-mini';
import MobileSlider from './mobile-slider';
import MonoLabel from '@/core/components/ui/mono-label';

/** A fresh seed for "Surprise me": time and a random part, a whole number the generator accepts. */
const newSeed = () => (Date.now() ^ Math.floor(Math.random() * 0x7fffffff)) >>> 0;

/**
 * The first thing in the Look studio: every built-in look as a small live sample (a sideways snap strip, one tap applies it), "Surprise me" (a random look that always
 * reads well) and "Mix" (two looks blended). All three replace the whole look in one step, so Undo takes it back.
 */
export default function MobileLookPresets({ ctl, style }: { ctl: LookCtl; style: MobileStyle }) {
  const light = useAppScheme();
  const [mixing, setMixing] = useState(false);
  const [other, setOther] = useState<LookPresetId>('synthwave');
  const [amount, setAmount] = useState(50);
  const current = ctl.spec.preset;
  const changes = overrideCount(ctl.look);
  const mixed = () => mixLooks(ctl.look, { preset: other }, amount / 100);
  return (
    <div className="ml-presets">
      <div className="mc-size" role="radiogroup" aria-label="Look presets">
        <MonoLabel>Pick a look</MonoLabel>
        <div className="ml-gallery">
          {LOOK_PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              role="radio"
              aria-checked={current === p.id}
              className="ml-preset"
              title={p.hint}
              onClick={() => ctl.set(withPreset(ctl.look, p.id))}
            >
              <MobileLookMini look={{ preset: p.id }} light={light} style={style} />
              <b>{p.label}</b>
            </button>
          ))}
        </div>
        <small className="field-note">
          {lookPreset(current).hint}
          {changes > 0
            ? ` You changed ${changes} ${changes === 1 ? 'setting' : 'settings'} below.`
            : ''}
        </small>
      </div>
      <div className="ml-actions">
        <button
          type="button"
          className="btn primary"
          onClick={() => ctl.set(randomLook(newSeed()))}
        >
          <MagicWandIcon size={14} aria-hidden />
          Surprise me
        </button>
        <button
          type="button"
          className="btn"
          aria-expanded={mixing}
          onClick={() => setMixing(!mixing)}
        >
          <ShuffleIcon size={14} aria-hidden />
          Mix two looks
        </button>
        <button
          type="button"
          className="btn"
          disabled={changes === 0}
          title="Back to the look exactly as designed"
          onClick={() => ctl.set(withPreset(ctl.look, current))}
        >
          <ArrowCounterClockwiseIcon size={14} aria-hidden />
          Reset to {lookPreset(current).label}
        </button>
      </div>
      {mixing && (
        <div className="ml-mix">
          <small className="field-note">
            Blends the look you have now with another one. Colours and sizes meet in the middle; the
            result is always easy to read.
          </small>
          <div className="mc-size" role="radiogroup" aria-label="Mix with">
            <MonoLabel>Mix with</MonoLabel>
            <div className="mc-seg ml-mixwith">
              {LOOK_PRESETS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  role="radio"
                  aria-checked={other === p.id}
                  onClick={() => setOther(p.id)}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>
          <MobileSlider
            label="How much of the other look"
            value={amount}
            min={10}
            max={90}
            unit="%"
            onChange={setAmount}
          />
          <button type="button" className="btn primary" onClick={() => ctl.set(mixed())}>
            <ShuffleIcon size={14} aria-hidden />
            Apply the mix
          </button>
        </div>
      )}
    </div>
  );
}
