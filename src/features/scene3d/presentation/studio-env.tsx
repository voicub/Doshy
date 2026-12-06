'use client';
import { Environment, Lightformer } from '@react-three/drei';
import { BackSide } from 'three';

/**
 * Local image-based lighting from soft boxes. No network: the cube map is rendered once on mount.
 * Its strength follows the sky through `scene.environmentIntensity` (see SkyDriver); the colour cast comes from the hemisphere and sun.
 * Its own file so the scene (and the car finder) can use it without the post stack of `post-fx.tsx`, which loads only for the tiers that draw through it.
 */
export function Studio() {
  return (
    <Environment resolution={256} frames={1}>
      <mesh scale={80}>
        <sphereGeometry args={[1, 24, 16]} />
        <meshBasicMaterial color="#46566c" side={BackSide} />
      </mesh>
      <Lightformer
        form="rect"
        intensity={3}
        color="#ffe2c0"
        position={[0, 9, -2]}
        rotation-x={Math.PI / 2}
        scale={[14, 7, 1]}
      />
      <Lightformer
        form="rect"
        intensity={2}
        color="#ffe2c0"
        position={[-9, 3, 4]}
        rotation-y={Math.PI / 2}
        scale={[12, 3, 1]}
      />
      <Lightformer
        form="rect"
        intensity={2.4}
        color="#7fb2d8"
        position={[9, 2.5, -5]}
        rotation-y={-Math.PI / 2}
        scale={[10, 2, 1]}
      />
      <Lightformer form="ring" intensity={1.9} color="#7fb2d8" position={[0, 4, 10]} scale={6} />
    </Environment>
  );
}
