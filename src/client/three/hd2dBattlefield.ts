import * as THREE from 'three';
import { RIFT_MODIFIERS } from '../../shared/incursion/catalog';
import type { RiftModifierId } from '../../shared/incursion/types';
import { createCrackedPlazaTexture } from './hd2dTextures';

export type HD2DBattlefield = {
  group: THREE.Group;
  update: (delta: number, elapsed: number, stabilityPercent: number, riftId: RiftModifierId) => void;
  dispose: () => void;
};

type DebrisSpec = {
  x: number;
  y: number;
  z: number;
  scale: number;
  speed: number;
  phase: number;
};

export function createHD2DBattlefield(arenaTextureUrl: string): HD2DBattlefield {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  // 1. Curved illustrated Multiverse Catastrophe Cityscape panorama backdrop
  const texLoader = new THREE.TextureLoader();
  const skyTex = track(texLoader.load(arenaTextureUrl));
  skyTex.colorSpace = THREE.SRGBColorSpace;
  skyTex.anisotropy = 4;

  const skyGeo = track(
    new THREE.CylinderGeometry(32, 32, 22, 36, 1, true, Math.PI * 0.65, Math.PI * 0.7)
  );
  const skyMat = track(
    new THREE.MeshBasicMaterial({
      map: skyTex,
      side: THREE.BackSide,
      fog: false,
    })
  );
  const skyBackdrop = new THREE.Mesh(skyGeo, skyMat);
  skyBackdrop.position.set(0, 5.2, -5.5);
  group.add(skyBackdrop);

  // 2. Textured Shattered Street Plaza (Cracked comic asphalt & glowing rift fissure)
  const plazaTex = track(createCrackedPlazaTexture());
  const groundGeo = track(new THREE.PlaneGeometry(17.5, 9.2));
  const groundMat = track(
    new THREE.MeshStandardMaterial({
      map: plazaTex,
      roughness: 0.78,
      metalness: 0.18,
    })
  );
  const ground = new THREE.Mesh(groundGeo, groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(0, 0, -0.5);
  group.add(ground);

  // Front cliff thickness edge so the battle street feels like an elevated fractured slab
  const cliffGeo = track(new THREE.BoxGeometry(17.5, 1.4, 0.4));
  const cliffMat = track(new THREE.MeshStandardMaterial({ color: 0x090d1a, roughness: 0.9 }));
  const backDropEdge = new THREE.Mesh(cliffGeo, cliffMat);
  backDropEdge.position.set(0, -0.7, -5.1);
  group.add(backDropEdge);

  // 3. Midground Ruined Concrete Slabs & Twisted Steel Beams behind the combat line
  const slabGeo = track(new THREE.BoxGeometry(1, 1, 1));
  const slabMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.85,
      metalness: 0.25,
    })
  );
  const girderMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x334155,
      metalness: 0.75,
      roughness: 0.38,
    })
  );

  const ruinConfigs = [
    { x: -5.4, y: 0.55, z: -3.9, sx: 2.2, sy: 1.4, sz: 0.7, rz: 0.18 },
    { x: -2.9, y: 0.35, z: -4.4, sx: 1.7, sy: 0.9, sz: 0.65, rz: -0.14 },
    { x: 2.8, y: 0.45, z: -4.2, sx: 1.9, sy: 1.1, sz: 0.7, rz: 0.12 },
    { x: 5.5, y: 0.7, z: -3.7, sx: 2.3, sy: 1.6, sz: 0.75, rz: -0.22 },
  ];
  for (const r of ruinConfigs) {
    const slab = new THREE.Mesh(slabGeo, slabMat);
    slab.position.set(r.x, r.y, r.z);
    slab.rotation.set(0.08, r.x * 0.08, r.rz);
    slab.scale.set(r.sx, r.sy, r.sz);
    group.add(slab);

    const beam = new THREE.Mesh(slabGeo, girderMat);
    beam.position.set(r.x + (r.x > 0 ? -0.35 : 0.35), r.y + r.sy * 0.45, r.z);
    beam.rotation.set(0.15, 0.2, r.rz * 2.1);
    beam.scale.set(0.14, 1.8, 0.14);
    group.add(beam);
  }

  // 4. Foreground Dark Silhouette Rubble (lower corners framing HD-2D parallax depth)
  const rubbleGeo = track(new THREE.DodecahedronGeometry(0.6, 0));
  const rubbleMat = track(new THREE.MeshStandardMaterial({ color: 0x070b14, roughness: 0.92 }));
  const fgLeft = new THREE.Mesh(rubbleGeo, rubbleMat);
  fgLeft.position.set(-4.8, 0.1, 2.75);
  fgLeft.scale.set(1.7, 0.7, 1.0);
  const fgRight = new THREE.Mesh(rubbleGeo, rubbleMat);
  fgRight.position.set(4.9, 0.12, 2.85);
  fgRight.scale.set(1.9, 0.75, 1.0);
  group.add(fgLeft, fgRight);

  // 5. Subtle 3D Rift Vortex Halo aligned over the sky tear + Drifting Background Debris Shards
  const portalGroup = new THREE.Group();
  portalGroup.position.set(0, 4.4, -10.5);

  const outerRingGeo = track(new THREE.TorusGeometry(2.65, 0.055, 8, 48));
  const outerRingMat = track(
    new THREE.MeshBasicMaterial({
      color: 0x22d3ee,
      transparent: true,
      opacity: 0.52,
      blending: THREE.AdditiveBlending,
    })
  );
  const outerRing = new THREE.Mesh(outerRingGeo, outerRingMat);

  const innerRingGeo = track(new THREE.TorusGeometry(2.1, 0.04, 8, 40));
  const innerRingMat = track(
    new THREE.MeshBasicMaterial({
      color: 0xf43f5e,
      transparent: true,
      opacity: 0.42,
      blending: THREE.AdditiveBlending,
    })
  );
  const innerRing = new THREE.Mesh(innerRingGeo, innerRingMat);
  portalGroup.add(outerRing, innerRing);
  group.add(portalGroup);

  const shardCount = 24;
  const shardGeo = track(new THREE.DodecahedronGeometry(0.18, 0));
  const shardMat = track(new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.75 }));
  const shardInst = new THREE.InstancedMesh(shardGeo, shardMat, shardCount);
  const dummy = new THREE.Object3D();
  const shards: DebrisSpec[] = [];

  for (let i = 0; i < shardCount; i++) {
    const t = i / (shardCount - 1);
    shards.push({
      x: THREE.MathUtils.lerp(-6.8, 6.8, t) + ((i % 3) - 1) * 0.4,
      y: 1.2 + (i % 5) * 0.85,
      z: -4.8 - (i % 4) * 1.4,
      scale: 0.5 + (i % 4) * 0.3,
      speed: 0.55 + (i % 4) * 0.25,
      phase: i * 1.3,
    });
  }
  group.add(shardInst);

  return {
    group,
    update(delta: number, elapsed: number, stabilityPercent: number, riftId: RiftModifierId) {
      const instability = stabilityPercent <= 34 ? 2.2 : stabilityPercent <= 60 ? 1.45 : 1.0;
      outerRingMat.color.set(stabilityPercent <= 34 ? '#ef4444' : RIFT_MODIFIERS[riftId].color);

      outerRing.rotation.z += delta * 0.35 * instability;
      innerRing.rotation.z -= delta * 0.55 * instability;

      for (let i = 0; i < shards.length; i++) {
        const s = shards[i]!;
        dummy.position.set(
          s.x,
          s.y + Math.sin(elapsed * s.speed * instability + s.phase) * (0.28 * instability),
          s.z
        );
        dummy.rotation.set(elapsed * 0.25 * s.speed, elapsed * 0.35 * s.speed, s.phase);
        dummy.scale.setScalar(s.scale);
        dummy.updateMatrix();
        shardInst.setMatrixAt(i, dummy.matrix);
      }
      shardInst.instanceMatrix.needsUpdate = true;
    },
    dispose() {
      for (const d of disposables) d.dispose();
    },
  };
}
