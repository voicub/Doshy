import type { ReactNode } from 'react';
import { A, FILL, Wall, Floor, Glass, Knob, Arrow, V } from './opening-thumb-parts';

export const WINDOW_ICONS: Record<
  | 'casement'
  | 'twin'
  | 'picture'
  | 'sliding'
  | 'tiltTurn'
  | 'bay'
  | 'arched'
  | 'round'
  | 'highWindow'
  | 'glassBlock'
  | 'shopfront',
  ReactNode
> = {
  casement: (
    <>
      <Wall />
      <rect x={10} y={8} width={28} height={30} />
      <rect x={13} y={11} width={22} height={24} />
      <Glass {...{ x: 13, y: 11, w: 22, h: 24 }} />
      <path d="M13 23h22" opacity={0.7} />
      <path d="M10 38h28M8 40h32" opacity={0.6} />
      <V x1={13} x2={35} y1={11} y2={35} />
    </>
  ),
  twin: (
    <>
      <Wall />
      <rect x={6} y={10} width={36} height={28} />
      <path d="M24 10v28" />
      <Glass {...{ x: 8, y: 12, w: 14, h: 24 }} />
      <Glass {...{ x: 26, y: 12, w: 14, h: 24 }} />
      <path d="M6 38h36M4 40h40" opacity={0.6} />
      <path d="M8 12l14 12-14 12M40 12L26 24l14 12" stroke={A} strokeDasharray="2 1.5" />
    </>
  ),
  picture: (
    <>
      <Wall />
      <rect x={6} y={8} width={36} height={30} />
      <rect x={9} y={11} width={30} height={24} />
      <Glass {...{ x: 9, y: 11, w: 30, h: 24 }} />
      <path d="M6 38h36M4 40h40" opacity={0.6} />
      <path d="M15 31l9-14M20 31l9-14" stroke={A} />
    </>
  ),
  sliding: (
    <>
      <Wall />
      <rect x={6} y={10} width={36} height={28} />
      <rect x={8} y={12} width={18} height={24} />
      <Glass {...{ x: 8, y: 12, w: 18, h: 24 }} />
      <rect x={22} y={12} width={18} height={24} />
      <Glass {...{ x: 22, y: 12, w: 18, h: 24 }} />
      <path d="M6 38h36M4 40h40" opacity={0.6} />
      <Arrow d="M14 24h14M25 21l3 3-3 3" />
    </>
  ),
  tiltTurn: (
    <>
      <Wall />
      <rect x={10} y={8} width={28} height={30} />
      <rect x={13} y={11} width={22} height={24} />
      <Glass {...{ x: 13, y: 11, w: 22, h: 24 }} />
      <path d="M13 35l11-8 11 8" stroke={A} strokeDasharray="2 1.5" />
      <path d="M13 11l22 12-22 12" opacity={0.6} strokeDasharray="2 1.5" />
      <path d="M10 38h28M8 40h32" opacity={0.6} />
      <Knob x={32} y={23} />
    </>
  ),
  bay: (
    <>
      <Wall />
      <path d="M6 12l10 6v16L6 38z" />
      <path d="M42 12l-10 6v16l10 4z" />
      <rect x={16} y={18} width={16} height={16} />
      <path d="M6 12l10 6M42 12l-10 6M6 38l10-4M42 38l-10-4" />
      <Glass {...{ x: 16, y: 18, w: 16, h: 16 }} />
      <path d="M16 18v16M32 18v16" stroke={A} />
    </>
  ),
  arched: (
    <>
      <Wall />
      <path d="M13 42V18a11 11 0 0 1 22 0v24z" />
      <path d="M17 38V19a7 7 0 0 1 14 0v19z" fill="currentColor" fillOpacity={FILL} />
      <path d="M17 26h14" opacity={0.7} />
      <path d="M24 12v26" opacity={0.7} />
      <path d="M17 19h14" stroke={A} />
      <path d="M11 42h26" opacity={0.6} />
    </>
  ),
  round: (
    <>
      <Wall />
      <circle cx={24} cy={24} r={16} />
      <circle cx={24} cy={24} r={13} fill="currentColor" fillOpacity={FILL} />
      <path d="M24 11v26M11 24h26" opacity={0.7} />
      <circle cx={24} cy={24} r={4} stroke={A} />
    </>
  ),
  highWindow: (
    <>
      <Wall />
      <rect x={8} y={10} width={32} height={10} />
      <rect x={10} y={12} width={28} height={6} />
      <Glass {...{ x: 10, y: 12, w: 28, h: 6 }} />
      <path d="M17 12v6M24 12v6M31 12v6" opacity={0.7} />
      <path d="M8 20h32" opacity={0.6} />
      <path d="M14 30h20" stroke={A} strokeDasharray="2 2" />
    </>
  ),
  glassBlock: (
    <>
      <Wall />
      <rect x={10} y={10} width={28} height={28} fill="currentColor" fillOpacity={FILL} />
      <path d="M17 10v28M24 10v28M31 10v28M10 17h28M10 24h28M10 31h28" />
      <path d="M12 15l3-3M12 22l3-3" stroke={A} />
    </>
  ),
  shopfront: (
    <>
      <Wall />
      <Floor />
      <rect x={4} y={8} width={40} height={36} />
      <rect x={4} y={34} width={40} height={10} fill="currentColor" fillOpacity={0.2} />
      <path d="M17 8v26M31 8v26M4 16h40" />
      <Glass {...{ x: 4, y: 8, w: 40, h: 26 }} />
      <path d="M4 16h40" stroke={A} />
    </>
  ),
};
