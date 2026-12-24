'use client';
import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import type { Group } from 'three';
import type { Def } from '@/features/catalog/domain/catalog.utils';
import type { HAState } from '@/features/devices/domain/ha-state.model';
import type { ItemFrame } from '@/features/devices/domain/item-frame.model';
import type { Item } from '@/features/plans/domain/plan.model';
import { useReducedMotion } from '@/core/hooks/use-reduced-motion';
import { useDeskDrive } from '@/features/standing-desk/application/use-desk-drive';
import {
  pressDeskArrow,
  recallDeskMemory,
} from '@/features/standing-desk/application/desk-keypad.service';

type KeyProps = { id: string; dir: 1 | -1; at: [number, number, number] };

/** An invisible button over one arrow of the keypad, a good deal bigger than the drawn key so a finger or a far away mouse can hit it. */
function Key({ id, dir, at }: KeyProps) {
  return (
    <mesh
      position={at}
      onPointerDown={(e) => {
        e.stopPropagation();
        pressDeskArrow(id, dir);
      }}
      onClick={(e) => e.stopPropagation()}
      onDoubleClick={(e) => {
        e.stopPropagation();
        recallDeskMemory(id, dir);
      }}
      onPointerOver={() => (document.body.style.cursor = 'pointer')}
      onPointerOut={() => (document.body.style.cursor = '')}
    >
      <boxGeometry args={[0.05, 0.08, 0.1]} />
      <meshBasicMaterial transparent opacity={0} depthWrite={false} colorWrite={false} />
    </mesh>
  );
}

type RigProps = {
  item: Item;
  def: Def;
  st: HAState | undefined;
  frame: ItemFrame;
  /** Live view: the keypad answers presses. The editing views keep clicks for picking the desk. */
  keypad: boolean;
  animate: boolean;
};

/** What makes a height adjustable desk move: the per frame drive (the parts' lift) and, in the Live view, the keypad buttons riding on the underside of the desktop. Lives inside the piece's body group. */
export default function DeskRig({ item, def, st, frame, keypad, animate }: RigProps) {
  const reduced = useReducedMotion();
  useDeskDrive({ item, def, st, lift: frame.lift, animate, smooth: !reduced });
  const pad = useRef<Group>(null);
  useFrame(() => {
    if (pad.current) pad.current.position.y = frame.lift.current;
  });
  const at = def.lift?.pad;
  if (!keypad || !at) return null;
  return (
    <group ref={pad}>
      <Key id={item.id} dir={1} at={[at[0] + 0.012, at[1], at[2] - 0.03]} />
      <Key id={item.id} dir={-1} at={[at[0] + 0.06, at[1], at[2] - 0.03]} />
    </group>
  );
}
