import type { ReactNode } from 'react';
import { A, FILL, Wall, Floor, Glass, Knob, Arrow, V, DR } from './opening-thumb-parts';

export const DOOR_ICONS: Record<
  | 'single'
  | 'double'
  | 'slidingGlass'
  | 'french'
  | 'sidelight'
  | 'pocket'
  | 'folding'
  | 'arch'
  | 'passage'
  | 'garageSectional'
  | 'garageRoller'
  | 'gate'
  | 'wicket',
  ReactNode
> = {
  single: (
    <>
      <Wall />
      <Floor />
      <rect {...DR} />
      <Glass {...{ x: 15, y: 8, w: 18, h: 34 }} />
      <Knob x={31} y={26} />
      <V x1={13} x2={35} y1={6} y2={44} />
    </>
  ),
  double: (
    <>
      <Wall />
      <Floor />
      <rect x={6} y={6} width={36} height={38} />
      <path d="M24 6v38" />
      <Glass {...{ x: 8, y: 8, w: 14, h: 34 }} />
      <Glass {...{ x: 26, y: 8, w: 14, h: 34 }} />
      <Knob x={21} y={26} />
      <Knob x={27} y={26} />
      <path d="M6 6l9 19L6 44M42 6l-9 19 9 19" stroke={A} strokeDasharray="2 1.5" />
    </>
  ),
  slidingGlass: (
    <>
      <Wall />
      <Floor />
      <rect x={6} y={8} width={36} height={36} />
      <rect x={6} y={8} width={20} height={36} />
      <Glass {...{ x: 6, y: 8, w: 20, h: 36 }} />
      <rect x={22} y={8} width={20} height={36} />
      <Glass {...{ x: 22, y: 8, w: 20, h: 36 }} />
      <Arrow d="M14 26h14M25 23l3 3-3 3" />
    </>
  ),
  french: (
    <>
      <Wall />
      <Floor />
      <rect x={8} y={6} width={32} height={38} />
      <path d="M24 6v38" />
      <path d="M16 6v38M32 6v38M8 19h32M8 32h32" opacity={0.7} />
      <Glass {...{ x: 8, y: 6, w: 32, h: 38 }} />
      <path d="M8 6l9 19-9 19M40 6l-9 19 9 19" stroke={A} strokeDasharray="2 1.5" />
    </>
  ),
  sidelight: (
    <>
      <Wall />
      <Floor />
      <rect x={9} y={6} width={20} height={38} />
      <rect x={29} y={6} width={9} height={38} />
      <Glass {...{ x: 29, y: 6, w: 9, h: 38 }} />
      <Knob x={26} y={26} />
      <V x1={9} x2={29} y1={6} y2={44} />
    </>
  ),
  pocket: (
    <>
      <Wall />
      <Floor />
      <path d="M4 5h40" />
      <path d="M24 9h20v35H24" opacity={0.7} strokeDasharray="2 2" />
      <rect x={14} y={9} width={20} height={35} fill="currentColor" fillOpacity={FILL} />
      <Knob x={17} y={28} />
      <Arrow d="M20 5l-4 0M24 3l-3 2 3 2" />
    </>
  ),
  folding: (
    <>
      <Wall />
      <Floor />
      <rect x={5} y={14} width={38} height={30} />
      <path d="M5 14l5 5 5-5 5 5 5-5 5 5 5-5 5 5" stroke={A} />
      <path d="M10 19v25M20 19v25M30 19v25M40 19v25" opacity={0.7} />
      <Glass {...{ x: 5, y: 19, w: 38, h: 25 }} />
    </>
  ),
  arch: (
    <>
      <Wall />
      <Floor />
      <path d="M13 44V18a11 11 0 0 1 22 0v26" />
      <path d="M17 44V19a7 7 0 0 1 14 0v25" opacity={0.4} />
      <path d="M24 4v3" stroke={A} />
    </>
  ),
  passage: (
    <>
      <Wall />
      <Floor />
      <path d="M13 44V6h22v38" />
      <path d="M13 6h22" strokeDasharray="1.5 2" />
      <path d="M17 44h14" opacity={0.5} />
    </>
  ),
  garageSectional: (
    <>
      <Wall />
      <Floor />
      <rect x={5} y={12} width={38} height={32} fill="currentColor" fillOpacity={0.08} />
      <path d="M5 20h38M5 28h38M5 36h38" />
      <path d="M11 15h6M20 15h6M29 15h6" opacity={0.6} />
      <Arrow d="M24 40V25M20 29l4-4 4 4" />
    </>
  ),
  garageRoller: (
    <>
      <Wall />
      <Floor />
      <rect x={5} y={6} width={38} height={6} fill="currentColor" fillOpacity={0.2} />
      <rect x={5} y={12} width={38} height={32} />
      <path d="M5 16h38M5 20h38M5 24h38M5 28h38M5 32h38M5 36h38M5 40h38" opacity={0.55} />
      <Arrow d="M24 40V22M20 26l4-4 4 4" />
    </>
  ),
  gate: (
    <>
      <Floor />
      <path d="M6 44V22M42 44V22" strokeWidth={2} />
      <path d="M10 28h28M10 38h28" />
      <path d="M13 44V24M18 44V24M23 44V24M28 44V24M33 44V24M38 44V24" opacity={0.85} />
      <V x1={10} x2={38} y1={24} y2={44} />
    </>
  ),
  wicket: (
    <>
      <Floor />
      <path d="M12 44V22M36 44V22" strokeWidth={2} />
      <path d="M15 28h18M15 38h18" />
      <path d="M18 44V24M23 44V24M28 44V24M33 44V24" opacity={0.85} />
      <V x1={15} x2={33} y1={24} y2={44} />
    </>
  ),
};
