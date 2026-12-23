import {
  DirectionalLight,
  Group,
  HemisphereLight,
  PerspectiveCamera,
  Scene,
  WebGLRenderer,
} from 'three';
import { instanceOf } from '@/features/models/domain/model-load.utils';
import type { Template, ThumbSize } from '@/features/models/domain/model-template.model';

/** A small picture of the model at the size the user chose, for the catalog. Uses a throwaway canvas and frees it. */
export function renderModelThumb(
  t: Template,
  dims: { w: number; d: number; h: number },
  px: ThumbSize,
): string {
  const canvas = document.createElement('canvas');
  const gl = new WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
  try {
    gl.setPixelRatio(1);
    gl.setSize(px.w, px.h, false);
    gl.setClearColor('#05070a', 1);
    const scene = new Scene();
    const holder = new Group();
    holder.scale.set(
      dims.w / Math.max(t.size.x, 1e-3),
      dims.h / Math.max(t.size.y, 1e-3),
      dims.d / Math.max(t.size.z, 1e-3),
    );
    holder.add(instanceOf(t, 'near')); // a file with two levels of detail must not draw both
    scene.add(holder, new HemisphereLight('#ffffff', '#556070', 1.6));
    const sun = new DirectionalLight('#ffffff', 2.2);
    sun.position.set(2, 4, 3);
    scene.add(sun);
    const radius = Math.hypot(dims.w, dims.h, dims.d) / 2;
    const cam = new PerspectiveCamera(32, px.w / px.h, 0.01, 100);
    const dist = (radius / Math.sin((cam.fov * Math.PI) / 360)) * 1.05;
    cam.position.set(dist * 0.62, dims.h / 2 + dist * 0.45, dist * 0.7);
    cam.lookAt(0, dims.h / 2, 0);
    gl.render(scene, cam);
    return canvas.toDataURL('image/jpeg', 0.82);
  } finally {
    gl.dispose();
    gl.forceContextLoss();
  }
}
