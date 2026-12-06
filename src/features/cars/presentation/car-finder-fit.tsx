'use client';
import {
  ArrowClockwiseIcon,
  ArrowDownIcon,
  ArrowsLeftRightIcon,
  ArrowUpIcon,
  MinusIcon,
  PlusIcon,
  WarningIcon,
} from '@phosphor-icons/react';
import { OrbitControls } from '@react-three/drei';
import { Canvas } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { BoxGeometry, EdgesGeometry } from 'three';
import { fitModel, nudge, type CarModelEntry } from '@/features/cars/domain/car-models.utils';
import { measureTemplate } from '@/features/cars/domain/car-template.utils';
import type { CarSpec } from '@/features/cars/domain/cars.utils';
import { Studio } from '@/features/scene3d/presentation/studio-env';
import CarModelMesh, { useRealTemplate } from './car-model-mesh';

const NUDGE = { up: 0.02, scale: 0.02 };
const PLATE = { text: '', style: 'eu' as const };

/** The car as it will look in the plan, with the published footprint drawn around it and an arrow where the front should be. */
function Preview({ spec, entry }: { spec: CarSpec; entry: CarModelEntry }) {
  const level = useRef(0);
  const box = useMemo(
    () => new EdgesGeometry(new BoxGeometry(spec.width, spec.height, spec.length)),
    [spec],
  );
  useEffect(() => () => box.dispose(), [box]);
  return (
    <>
      <Studio />
      <hemisphereLight args={['#ffffff', '#556070', 0.9]} />
      <directionalLight position={[3, 6, 4]} intensity={2.2} />
      <CarModelMesh
        spec={spec}
        entry={entry}
        finish="gloss"
        level={level}
        ghost={false}
        plate={PLATE}
      />
      <lineSegments geometry={box} position={[0, spec.height / 2, 0]}>
        <lineBasicMaterial color="#5ad7ff" transparent opacity={0.55} />
      </lineSegments>
      <mesh position={[0, 0.02, spec.length / 2 + 0.45]} rotation={[Math.PI / 2, 0, 0]}>
        <coneGeometry args={[0.16, 0.4, 16]} />
        <meshBasicMaterial color="#5ad7ff" />
      </mesh>
      <gridHelper args={[10, 20, '#1e3a47', '#12232b']} />
      <OrbitControls
        makeDefault
        enablePan={false}
        target={[0, spec.height / 2, 0]}
        minDistance={3}
        maxDistance={14}
        maxPolarAngle={Math.PI / 2 - 0.02}
      />
    </>
  );
}

/** Step 3: is it the right way round, on the ground and the right size? Big buttons; the car updates at once. */
export function Fit({
  spec,
  entry,
  onChange,
  onSave,
  onBack,
}: {
  spec: CarSpec;
  entry: CarModelEntry;
  onChange: (e: CarModelEntry) => void;
  onSave: () => void;
  onBack: () => void;
}) {
  const { tpl } = useRealTemplate(entry.resource);
  const measure = useMemo(() => (tpl ? measureTemplate(tpl) : null), [tpl]);
  const differs = measure
    ? fitModel(measure, entry.calib, { w: spec.width, d: spec.length, h: spec.height }).differs
    : false;
  const set = (c: Partial<CarModelEntry['calib']>) =>
    onChange({ ...entry, calib: nudge(entry.calib, c) });
  const c = entry.calib;
  return (
    <>
      <div className="cmf-fit">
        <div className="cmf-preview">
          <Canvas
            frameloop="demand"
            dpr={[1, 2]}
            camera={{ position: [5.2, 2.6, 5.4], fov: 32 }}
            aria-label="3D preview of the car"
            gl={{ antialias: true }}
          >
            <Preview spec={spec} entry={entry} />
          </Canvas>
        </div>
        <div className="cmf-side">
          <p className="cmf-help">
            The car should stand on the grid with its front toward the blue arrow, inside the blue
            box (the real size of a {spec.label}).
          </p>
          <div className="cmf-btns" role="group" aria-label="Turn and place the car">
            <button type="button" className="btn cmf-big" onClick={() => set({ rotY: c.rotY + 1 })}>
              <ArrowClockwiseIcon size={16} />
              Rotate 90°
            </button>
            <button type="button" className="btn cmf-big" onClick={() => set({ flip: !c.flip })}>
              <ArrowsLeftRightIcon size={16} />
              Flip front / back
            </button>
            <button
              type="button"
              className="btn cmf-big"
              onClick={() => set({ yOffset: c.yOffset + NUDGE.up })}
            >
              <ArrowUpIcon size={16} />
              Move up
            </button>
            <button
              type="button"
              className="btn cmf-big"
              onClick={() => set({ yOffset: c.yOffset - NUDGE.up })}
            >
              <ArrowDownIcon size={16} />
              Move down
            </button>
            <button type="button" className="btn cmf-big" onClick={() => set({ yOffset: 0 })}>
              Fix ground
            </button>
            <button
              type="button"
              className="btn cmf-big"
              onClick={() => set({ scale: c.scale + NUDGE.scale })}
            >
              <PlusIcon size={16} />
              Bigger
            </button>
            <button
              type="button"
              className="btn cmf-big"
              onClick={() => set({ scale: c.scale - NUDGE.scale })}
            >
              <MinusIcon size={16} />
              Smaller
            </button>
          </div>
          {differs && (
            <p className="cmf-warn" role="status">
              <WarningIcon size={14} /> This looks like a different generation. It is sized to the
              right length, but its shape is a bit different from the real {spec.label}. You can
              still use it.
            </p>
          )}
          {!measure && tpl && (
            <p className="cmf-warn" role="alert">
              <WarningIcon size={14} /> This model has no car-like shape in it.
            </p>
          )}
          <p className="cmf-credit">{entry.attribution.line}</p>
        </div>
      </div>
      <footer className="pb-foot">
        <button type="button" className="btn" onClick={onBack}>
          Choose another
        </button>
        <button type="button" className="btn primary" onClick={onSave} disabled={!measure}>
          Use this model
        </button>
      </footer>
    </>
  );
}
