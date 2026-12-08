import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';

export type LoadedHeroRig = {
  scene: THREE.Object3D;
  animations: THREE.AnimationClip[];
};

const HERO_RIG_PATH = 'assets/models/hero-rig.glb';

let cachedRigPromise: Promise<LoadedHeroRig> | null = null;

export function loadHeroBaseRig(): Promise<LoadedHeroRig> {
  if (cachedRigPromise) return cachedRigPromise;

  const loader = new GLTFLoader();
  cachedRigPromise = new Promise<LoadedHeroRig>((resolve, reject) => {
    loader.load(
      HERO_RIG_PATH,
      (gltf: GLTF) => {
        gltf.scene.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
            obj.frustumCulled = false;
            obj.castShadow = false;
            obj.receiveShadow = false;
          }
        });
        resolve({
          scene: gltf.scene,
          animations: gltf.animations,
        });
      },
      undefined,
      (error) => {
        cachedRigPromise = null;
        reject(error instanceof Error ? error : new Error(String(error)));
      }
    );
  });

  return cachedRigPromise;
}

export function cloneRiggedCharacter(base: LoadedHeroRig): THREE.Object3D {
  return SkeletonUtils.clone(base.scene);
}

export function disposeObject3D(root: THREE.Object3D): void {
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.geometry.dispose();
      if (Array.isArray(obj.material)) {
        obj.material.forEach((m) => m.dispose());
      } else if (obj.material) {
        obj.material.dispose();
      }
    }
  });
}
