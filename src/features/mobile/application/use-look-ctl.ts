'use client';
import { useMemo } from 'react';
import type { MobileStyle } from '@/features/mobile/domain/mobile-dashboard.model';
import type { LookSection, LookSpec, MobileLook } from '@/features/mobile/domain/mobile-look.model';
import { resetLookPart, setLookPart } from '@/features/mobile/domain/mobile-look-edit.utils';
import { resolveLook, type ResolvedLook } from '@/features/mobile/domain/mobile-look-resolve.utils';

/** What every control of the Look studio needs: the look as the viewer would draw it, and how to change it (each call is one undo step in the store). */
export type LookCtl = {
  look: MobileLook | undefined;
  /** resolved as designed (no light/dark adaptation, full tier): what the studio's numbers and checks are about */
  spec: ResolvedLook;
  /** change some fields of one section */
  part: <S extends LookSection>(section: S, patch: Partial<LookSpec[S]>) => void;
  reset: (section: LookSection) => void;
  /** replace the whole look */
  set: (look: MobileLook) => void;
};

export function useLookCtl(
  look: MobileLook | undefined,
  style: Pick<MobileStyle, 'radius' | 'glass' | 'glow'>,
  onChange: (look: MobileLook) => void,
): LookCtl {
  return useMemo(
    () => ({
      look,
      spec: resolveLook(look, null, 'high', style),
      part: (section, patch) => onChange(setLookPart(look, section, patch)),
      reset: (section) => onChange(resetLookPart(look, section)),
      set: onChange,
    }),
    [look, style, onChange],
  );
}
