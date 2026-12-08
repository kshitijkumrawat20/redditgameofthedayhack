import * as THREE from 'three';
import { RIFT_MODIFIERS } from '../../shared/incursion/catalog';
import type { RiftModifierId } from '../../shared/incursion/types';

export type Battlefield3D = {
  group: THREE.Group;
  portalGroup: THREE.Group;
  update: (delta: number, elapsed: number, stabilityPercent: number, riftId: RiftModifierId) => void;
  dispose: () => void;
};

type DebrisData = {
  x: number;
  y: number;
  z: number;
  scale: number;
  speed: number;
  phase: number;
};

export function createBattlefield3D(arenaTextureUrl: string): Battlefield3D {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];

  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  // 1. Distant curved sky panorama reusing our high-res Battleworld illustration
  const texLoader = new THREE.TextureLoader();
  const bgTex = texLoader.load(arenaTextureUrl);
  bgTex.colorSpace = THREE.SRGBColorSpace;
  track(bgTex);

  const skyGeo = track(new THREE.CylinderGeometry(42, 42, 28, 32, 1, true, Math.PI * 0.62, Math.PI * 0.76));
  const skyMat = track(
    new THREE.MeshBasicMaterial({
      map: bgTex,
      side: THREE.BackSide,
      fog: false,
      transparent: true,
      opacity: 0.78,
    })
  );
  const skyBackdrop = new THREE.Mesh(skyGeo, skyMat);
  skyBackdrop.position.set(0, 6.2, -8);
  group.add(skyBackdrop);

  // 2. Elevated Battleworld Combat Platform (Multi-tiered octagonal deck)
  const deckGeo = track(new THREE.CylinderGeometry(9.6, 10.6, 0.9, 8));
  const deckMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      metalness: 0.45,
      roughness: 0.62,
    })
  );
  const mainDeck = new THREE.Mesh(deckGeo, deckMat);
  mainDeck.position.set(0, -0.45, 0);
  mainDeck.scale.set(1.22, 1, 0.76);
  group.add(mainDeck);

  const innerGeo = track(new THREE.CylinderGeometry(7.9, 8.4, 0.16, 8));
  const innerMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      metalness: 0.55,
      roughness: 0.48,
    })
  );
  const innerDeck = new THREE.Mesh(innerGeo, innerMat);
  innerDeck.position.set(0, 0.02, 0);
  innerDeck.scale.set(1.2, 1, 0.74);
  group.add(innerDeck);

  // Glowing Arena Perimeter Energy Rim
  const rimGeo = track(new THREE.TorusGeometry(8.9, 0.08, 8, 48));
  const rimMat = track(
    new THREE.MeshBasicMaterial({
      color: 0x22d3ee,
      transparent: true,
      opacity: 0.85,
    })
  );
  const deckRim = new THREE.Mesh(rimGeo, rimMat);
  deckRim.rotation.x = Math.PI / 2;
  deckRim.position.y = 0.08;
  deckRim.scale.set(1.18, 0.72, 1);
  group.add(deckRim);

  // Doctor Doom elevated stone dais on the right
  const daisGeo = track(new THREE.CylinderGeometry(2.0, 2.35, 0.28, 8));
  const daisMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x064e3b,
      emissive: 0x064e3b,
      emissiveIntensity: 0.35,
      metalness: 0.6,
      roughness: 0.35,
    })
  );
  const doomDais = new THREE.Mesh(daisGeo, daisMat);
  doomDais.position.set(2.55, 0.14, 0.0);
  group.add(doomDais);

  // 3. Destroyed Futuristic City Skyline (Low-poly ruined skyscrapers around abyss)
  const buildingGeo = track(new THREE.BoxGeometry(1, 1, 1));
  const buildingMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      emissive: 0x0f172a,
      emissiveIntensity: 0.55,
      metalness: 0.52,
      roughness: 0.62,
    })
  );
  const windowStripGeo = track(new THREE.BoxGeometry(0.78, 0.14, 1.03));
  const windowStripMat = track(
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.72,
    })
  );

  const citySpecs = [
    { x: -12.8, y: 1.5, z: -10.5, w: 2.5, h: 11, d: 2.5, tiltZ: 0.12 },
    { x: -9.5, y: 0.8, z: -14.0, w: 3.0, h: 14, d: 3.0, tiltZ: -0.06 },
    { x: -5.4, y: 1.2, z: -16.8, w: 2.6, h: 12, d: 2.4, tiltZ: 0.08 },
    { x: 5.8, y: 1.0, z: -16.5, w: 2.8, h: 15, d: 2.6, tiltZ: -0.14 },
    { x: 10.2, y: 1.8, z: -13.5, w: 2.7, h: 13, d: 2.7, tiltZ: 0.09 },
    { x: 13.2, y: 1.2, z: -9.8, w: 2.5, h: 10, d: 2.5, tiltZ: -0.11 },
  ];

  const cityInst = new THREE.InstancedMesh(buildingGeo, buildingMat, citySpecs.length);
  const dummy = new THREE.Object3D();
  citySpecs.forEach((b, idx) => {
    dummy.position.set(b.x, b.y, b.z);
    dummy.rotation.set(0.05, idx * 0.4, b.tiltZ);
    dummy.scale.set(b.w, b.h, b.d);
    dummy.updateMatrix();
    cityInst.setMatrixAt(idx, dummy.matrix);

    const winStrip = new THREE.Mesh(windowStripGeo, windowStripMat);
    winStrip.position.set(b.x, b.y + b.h * 0.25, b.z);
    winStrip.rotation.set(0.05, idx * 0.4, b.tiltZ);
    winStrip.scale.set(b.w, 1, b.d);
    group.add(winStrip);

    const winStripLow = new THREE.Mesh(windowStripGeo, windowStripMat);
    winStripLow.position.set(b.x, b.y + b.h * 0.05, b.z);
    winStripLow.rotation.set(0.05, idx * 0.4, b.tiltZ);
    winStripLow.scale.set(b.w, 1, b.d);
    group.add(winStripLow);
  });
  cityInst.instanceMatrix.needsUpdate = true;
  group.add(cityInst);

  // 4. Animated 3D Multiverse Incursion Portal & Colliding Fractured Planets
  const portalGroup = new THREE.Group();
  portalGroup.position.set(0, 6.2, -16.5);

  const portalCoreGeo = track(new THREE.CircleGeometry(3.2, 32));
  const portalCoreMat = track(
    new THREE.MeshBasicMaterial({
      color: 0x0ea5e9,
      transparent: true,
      opacity: 0.28,
      side: THREE.DoubleSide,
    })
  );
  const portalCore = new THREE.Mesh(portalCoreGeo, portalCoreMat);

  const portalOuterGeo = track(new THREE.TorusGeometry(4.1, 0.16, 10, 48));
  const portalOuterMat = track(
    new THREE.MeshBasicMaterial({
      color: 0x22d3ee,
      transparent: true,
      opacity: 0.85,
    })
  );
  const portalOuter = new THREE.Mesh(portalOuterGeo, portalOuterMat);

  const portalInnerGeo = track(new THREE.TorusGeometry(3.15, 0.11, 8, 36));
  const portalInnerMat = track(
    new THREE.MeshBasicMaterial({
      color: 0xf43f5e,
      transparent: true,
      opacity: 0.78,
    })
  );
  const portalInner = new THREE.Mesh(portalInnerGeo, portalInnerMat);
  portalInner.rotation.y = 0.35;

  // Fractured colliding planets flanking the sky rift
  const planetGeo = track(new THREE.IcosahedronGeometry(2.35, 1));
  const planetCyanMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x0284c7,
      emissive: 0x0369a1,
      emissiveIntensity: 0.5,
      roughness: 0.7,
    })
  );
  const planetCrimsonMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x9f1239,
      emissive: 0xe11d48,
      emissiveIntensity: 0.55,
      roughness: 0.65,
    })
  );
  const planetLeft = new THREE.Mesh(planetGeo, planetCyanMat);
  planetLeft.position.set(-7.6, 2.4, -4.2);
  planetLeft.scale.set(1.05, 0.92, 1.0);

  const planetRight = new THREE.Mesh(planetGeo, planetCrimsonMat);
  planetRight.position.set(7.8, 2.8, -5.0);
  planetRight.scale.set(0.95, 1.08, 0.95);

  portalGroup.add(portalCore, portalOuter, portalInner, planetLeft, planetRight);
  group.add(portalGroup);

  // 5. Instanced Floating Rocks & Shattered Ruins (kept in background arc so camera view stays clear)
  const debrisCount = 34;
  const rockGeo = track(new THREE.DodecahedronGeometry(0.32, 0));
  const rockMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x475569,
      metalness: 0.35,
      roughness: 0.72,
    })
  );
  const debrisInst = new THREE.InstancedMesh(rockGeo, rockMat, debrisCount);
  const debrisList: DebrisData[] = [];
  for (let i = 0; i < debrisCount; i++) {
    // Arc strictly behind the battle deck (-PI to 0) so rocks never float across the foreground
    const angle = -Math.PI * (0.06 + (i / (debrisCount - 1)) * 0.88);
    const radius = 8.2 + (i % 5) * 1.8;
    const d: DebrisData = {
      x: Math.cos(angle) * radius * 1.15,
      y: 0.6 + (i % 6) * 1.15,
      z: Math.sin(angle) * radius * 0.75 - 3.2,
      scale: 0.42 + (i % 4) * 0.28,
      speed: 0.55 + (i % 5) * 0.28,
      phase: i * 1.1,
    };
    debrisList.push(d);
  }
  group.add(debrisInst);

  return {
    group,
    portalGroup,
    update(delta: number, elapsed: number, stabilityPercent: number, riftId: RiftModifierId) {
      const instability = stabilityPercent <= 34 ? 2.4 : stabilityPercent <= 60 ? 1.5 : 1.0;
      const riftHex = RIFT_MODIFIERS[riftId].color;

      portalOuterMat.color.set(stabilityPercent <= 34 ? '#ef4444' : riftHex);
      rimMat.color.set(stabilityPercent <= 34 ? '#ef4444' : riftHex);

      portalOuter.rotation.z += delta * 0.45 * instability;
      portalInner.rotation.z -= delta * 0.7 * instability;
      portalInner.rotation.x = Math.sin(elapsed * 0.8) * 0.22;
      planetLeft.rotation.y += delta * 0.08 * instability;
      planetRight.rotation.y -= delta * 0.1 * instability;

      for (let i = 0; i < debrisList.length; i++) {
        const d = debrisList[i]!;
        const bob = Math.sin(elapsed * d.speed * instability + d.phase) * (0.45 * instability);
        dummy.position.set(d.x, d.y + bob, d.z);
        dummy.rotation.set(elapsed * 0.3 * d.speed, elapsed * 0.4 * d.speed, d.phase);
        dummy.scale.setScalar(d.scale);
        dummy.updateMatrix();
        debrisInst.setMatrixAt(i, dummy.matrix);
      }
      debrisInst.instanceMatrix.needsUpdate = true;
    },
    dispose() {
      for (const d of disposables) {
        d.dispose();
      }
    },
  };
}
