import * as THREE from 'three';
import { FRAMES, papercut, type Papercut } from '../../shared/papercut';
import type { Doodle } from '../../shared/doodle';

export { FRAMES };
export interface Cutout extends Papercut { texture: THREE.CanvasTexture }

/** A paper cut-out ready for the 3D world. */
export function makeCutout(src: Doodle, res = 256): Cutout {
  const p = papercut(src, res);
  const texture = new THREE.CanvasTexture(p.sheet);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.repeat.set(1 / FRAMES, 1);
  return { ...p, texture };
}
