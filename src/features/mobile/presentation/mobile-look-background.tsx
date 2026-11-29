'use client';
import { ShuffleIcon } from '@phosphor-icons/react';
import {
  LOOK_FIELDS,
  type BackgroundKind,
  type MobileLook,
} from '@/features/mobile/domain/mobile-look.model';
import { setLookPart } from '@/features/mobile/domain/mobile-look-edit.utils';
import { lookPreset } from '@/features/mobile/domain/mobile-look-presets.utils';
import { useAppScheme } from '@/features/mobile/application/use-app-scheme';
import type { LookCtl } from '@/features/mobile/application/use-look-ctl';
import type { MobileStyle } from '@/features/mobile/domain/mobile-dashboard.model';
import MobileChoice, { type Choice } from './mobile-choice';
import MobileLookMini from './mobile-look-mini';
import MobileLookPhoto from './mobile-look-photo';
import MobileSlider from './mobile-slider';

const KINDS: readonly { value: BackgroundKind; label: string; hint: string }[] = [
  { value: 'aurora', label: 'Aurora', hint: 'Slow ribbons of light across the sky.' },
  { value: 'mesh', label: 'Mesh', hint: 'Soft blobs of colour that drift.' },
  { value: 'gradient', label: 'Gradient', hint: 'Two or three colours blending.' },
  { value: 'grid', label: 'Grid', hint: 'A glowing grid, like a control room.' },
  { value: 'stars', label: 'Stars', hint: 'A field of twinkling stars.' },
  { value: 'noise', label: 'Grain', hint: 'A soft, grainy surface.' },
  {
    value: 'weather',
    label: 'Weather',
    hint: 'A sky that follows the weather and the time of day outside.',
  },
  { value: 'solid', label: 'Plain', hint: 'One calm colour. The lightest on a Raspberry Pi.' },
  { value: 'photo', label: 'Picture', hint: 'Your own picture.' },
];
/** Which kinds use which slider (the rest ignore it, so the slider is not shown). */
const MOVES: readonly BackgroundKind[] = ['aurora', 'mesh', 'gradient', 'grid', 'stars', 'weather'];
const ANGLED: readonly BackgroundKind[] = ['gradient', 'noise', 'grid'];
const SEEDED: readonly BackgroundKind[] = ['aurora', 'mesh', 'stars'];

const asPhoto = (look: MobileLook | undefined, id: string): MobileLook =>
  setLookPart({ ...look, preset: look?.preset ?? 'aurora', photo: { id } }, 'background', {
    kind: 'photo',
  });

/** The page background: its kind (each drawn in the colours of the look), how fast it drifts, how strong it is, and for some kinds the angle, a new pattern, or a picture. */
export default function MobileLookBackground({ ctl, style }: { ctl: LookCtl; style: MobileStyle }) {
  const light = useAppScheme();
  const b = ctl.spec.background;
  const kinds = KINDS.filter((k) => k.value !== 'photo' || ctl.spec.photo !== null);
  const choices: Choice<BackgroundKind>[] = kinds.map((k) => ({
    value: k.value,
    label: k.label,
    hint: k.hint,
    art: (
      <MobileLookMini
        look={setLookPart(ctl.look, 'background', { kind: k.value })}
        light={light}
        style={style}
        only
      />
    ),
  }));
  const speedF = LOOK_FIELDS.background.speed;
  const intensityF = LOOK_FIELDS.background.intensity;
  return (
    <div className="mc-settings">
      <MobileChoice
        label="Background"
        value={b.kind}
        choices={choices}
        onChange={(kind) => ctl.part('background', { kind })}
      />
      {MOVES.includes(b.kind) && (
        <MobileSlider
          label="How fast it drifts"
          unit="%"
          value={b.speed}
          min={speedF.t === 'num' ? speedF.lo : 0}
          max={speedF.t === 'num' ? speedF.hi : 100}
          onChange={(speed) => ctl.part('background', { speed })}
        />
      )}
      <MobileSlider
        label="How strong"
        unit="%"
        value={b.intensity}
        min={intensityF.t === 'num' ? intensityF.lo : 0}
        max={intensityF.t === 'num' ? intensityF.hi : 100}
        onChange={(intensity) => ctl.part('background', { intensity })}
      />
      {ANGLED.includes(b.kind) && (
        <MobileSlider
          label="Direction"
          unit="deg"
          value={b.angle}
          min={0}
          max={360}
          onChange={(angle) => ctl.part('background', { angle })}
        />
      )}
      {SEEDED.includes(b.kind) && (
        <button
          type="button"
          className="btn"
          onClick={() => ctl.part('background', { seed: Math.floor(Math.random() * 999999) })}
        >
          <ShuffleIcon size={14} aria-hidden />
          New pattern
        </button>
      )}
      <MobileLookPhoto
        photo={ctl.spec.photo}
        onPick={(id) => ctl.set(asPhoto(ctl.look, id))}
        onClear={() => {
          const { photo: _gone, ...rest } = ctl.look ?? { preset: ctl.spec.preset };
          ctl.set(
            b.kind === 'photo'
              ? setLookPart(rest, 'background', {
                  kind: lookPreset(ctl.spec.preset).spec.background.kind,
                })
              : rest,
          );
        }}
      />
    </div>
  );
}
