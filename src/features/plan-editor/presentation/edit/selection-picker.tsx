'use client';
import { useRef } from 'react';
import type { Group } from 'three';
import CameraPresets from './camera-presets';
import Controller from './controller';
import HaMarkers from './ha-markers';
import Highlights from './highlights';
import Proxies from './proxies';
import SelectionScreen from './selection-screen';
import ViewInset from './view-inset';
import useForceCutaway from '@/features/plan-editor/application/use-force-cutaway';
import './edit.css';

/** HOME ASSISTANT view, inside the Canvas: click an item, a room floor or an opening to select it for linking. Nothing can be moved here. */
export default function SelectionPicker() {
  const proxies = useRef<Group>(null);
  useForceCutaway();
  return (
    <>
      <Proxies group={proxies} all />
      <Highlights furniture={false} />
      <HaMarkers />
      <SelectionScreen />
      <CameraPresets />
      <ViewInset />
      <Controller mode="ha" proxies={proxies} />
    </>
  );
}
