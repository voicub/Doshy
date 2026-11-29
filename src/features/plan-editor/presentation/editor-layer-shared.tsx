'use client';
import type { Sel, SelType } from '@/features/plans/domain/plan.model';
import { HALO } from '@/features/plan-editor/domain/plan-style.utils';

/** Is this the selected thing? */
export const isSelected = (sel: Sel, type: SelType, id: string) =>
  sel?.type === type && sel.id === id;

export const LABEL = 'var(--text)';
export const haloOf = (u: number) => ({ ...HALO, strokeWidth: HALO.strokeWidth * u });
export const sizeText = (w: number, h: number) => `${w.toFixed(2)} x ${h.toFixed(2)}`;

export type Scale = { u: number; px: number };
