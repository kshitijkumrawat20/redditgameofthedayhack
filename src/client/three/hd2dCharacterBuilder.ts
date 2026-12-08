import * as THREE from 'three';
import type { HeroId, HeroPosition } from '../../shared/incursion/types';
import { loadCrispSvgTexture } from './hd2dTextures';

export type HD2DAnimKind =
  | 'idle'
  | 'attack'
  | 'ultimate'
  | 'hit'
  | 'victory'
  | 'defeat';

export type HD2DCharacter = {
  kind: 'hero' | 'boss';
  id: string;
  group: THREE.Group;
  spritePivot: THREE.Group;
  spriteMesh: THREE.Mesh;
  spriteMat: THREE.MeshBasicMaterial;
  shadowMesh: THREE.Mesh;
  padRing: THREE.Mesh;
  targetRing: THREE.Mesh;
  ultRing: THREE.Mesh;
  shieldRing: THREE.Mesh;
  bossPhaseTextures?: readonly [THREE.Texture, THREE.Texture, THREE.Texture];
  bossAuraPlane?: THREE.Mesh;
  basePos: THREE.Vector3;
  position?: HeroPosition;
  alive: boolean;
  update: (delta: number, elapsed: number, camera: THREE.Camera) => void;
  triggerAnim: (kind: HD2DAnimKind) => void;
  setBossPhase?: (phase: 1 | 2 | 3) => void;
  dispose: () => void;
};

const HERO_HEIGHTS: Record<HeroId, number> = {
  volt9: 2.02,     // Iron Man
  kestrel: 2.1,    // Thor
  marrow: 2.38,    // Hulk (larger, heavier silhouette)
  vesper: 2.04,    // Doctor Strange
  solaris: 2.05,   // Captain America
  riftblade: 1.98, // Scarlet Witch
};

const POS_RING_COLORS: Record<HeroPosition, number> = {
  frontline: 0x38bdf8,
  middle: 0xf59e0b,
  support: 0xa855f7,
};

function createFloorVisuals(
  shadowTexture: THREE.Texture,
  ringColor: number,
  radius: number
): {
  shadowMesh: THREE.Mesh;
  padRing: THREE.Mesh;
  targetRing: THREE.Mesh;
  ultRing: THREE.Mesh;
  shieldRing: THREE.Mesh;
} {
  const shadowMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(radius * 2.3, radius * 1.15),
    new THREE.MeshBasicMaterial({
      map: shadowTexture,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    })
  );
  shadowMesh.rotation.x = -Math.PI / 2;
  shadowMesh.position.y = 0.015;

  const padRing = new THREE.Mesh(
    new THREE.RingGeometry(radius * 0.72, radius * 0.86, 32),
    new THREE.MeshBasicMaterial({
      color: ringColor,
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  padRing.rotation.x = -Math.PI / 2;
  padRing.position.y = 0.025;

  const targetRing = new THREE.Mesh(
    new THREE.RingGeometry(radius * 0.92, radius * 1.12, 32),
    new THREE.MeshBasicMaterial({
      color: 0xef4444,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  targetRing.rotation.x = -Math.PI / 2;
  targetRing.position.y = 0.032;

  const ultRing = new THREE.Mesh(
    new THREE.RingGeometry(radius * 0.6, radius * 0.96, 32),
    new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  ultRing.rotation.x = -Math.PI / 2;
  ultRing.position.y = 0.04;

  // Sleek translucent ground-to-waist energy halo ring (no noisy wireframe spheres!)
  const shieldRing = new THREE.Mesh(
    new THREE.TorusGeometry(radius * 0.95, 0.045, 8, 32),
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  shieldRing.rotation.x = Math.PI / 2;
  shieldRing.position.y = 0.75;

  return { shadowMesh, padRing, targetRing, ultRing, shieldRing };
}

export async function createHD2DHero(
  heroId: HeroId,
  spriteUrl: string,
  position: HeroPosition,
  shadowTexture: THREE.Texture
): Promise<HD2DCharacter> {
  const tex = await loadCrispSvgTexture(spriteUrl, 576, 792);
  const height = HERO_HEIGHTS[heroId];
  const width = height * (320 / 440);

  const group = new THREE.Group();
  group.userData = { entityType: 'hero', heroId };

  const spritePivot = new THREE.Group();
  const geo = new THREE.PlaneGeometry(width, height);
  geo.translate(0, height * 0.5, 0);

  const spriteMat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    alphaTest: 0.04,
    side: THREE.DoubleSide,
  });

  const spriteMesh = new THREE.Mesh(geo, spriteMat);
  spriteMesh.renderOrder = 5;
  spritePivot.add(spriteMesh);
  group.add(spritePivot);

  const floor = createFloorVisuals(shadowTexture, POS_RING_COLORS[position], width * 0.52);
  group.add(floor.shadowMesh, floor.padRing, floor.targetRing, floor.ultRing, floor.shieldRing);

  let animKind: HD2DAnimKind = 'idle';
  let animTime = 0;
  let flashTimer = 0;
  const phaseOffset = Math.random() * Math.PI * 2;

  const char: HD2DCharacter = {
    kind: 'hero',
    id: heroId,
    group,
    spritePivot,
    spriteMesh,
    spriteMat,
    ...floor,
    basePos: new THREE.Vector3(),
    position,
    alive: true,
    triggerAnim(next: HD2DAnimKind) {
      if (next === 'hit') flashTimer = 0.16;
      if (!this.alive && next !== 'idle') {
        animKind = 'defeat';
        animTime = 0;
        return;
      }
      animKind = next;
      animTime = 0;
    },
    update(delta: number, elapsed: number, camera: THREE.Camera) {
      // Face camera horizontally (Octopath HD-2D upright billboard behavior)
      spritePivot.lookAt(camera.position.x, group.position.y + 0.15, camera.position.z);

      if (flashTimer > 0) {
        flashTimer = Math.max(0, flashTimer - delta);
        spriteMat.color.setHex(0xff8888);
      } else if (!this.alive) {
        spriteMat.color.setHex(0x64748b);
      } else {
        spriteMat.color.setHex(0xffffff);
      }

      if (!this.alive || animKind === 'defeat') {
        spritePivot.position.set(0, -0.1, 0);
        spritePivot.rotation.z = -1.1;
        spritePivot.scale.set(0.95, 0.92, 1);
        spriteMat.opacity = 0.5;
        floor.shadowMesh.scale.setScalar(0.75);
        return;
      }

      spriteMat.opacity = 1;
      animTime += delta;

      // Default subtle character-specific idle breathing / flight
      let offsetX = 0;
      let offsetY = Math.sin(elapsed * 2.4 + phaseOffset) * 0.025;
      let scaleX = 1;
      let scaleY = 1 + Math.sin(elapsed * 2.4 + phaseOffset) * 0.022;
      let tiltZ = 0;

      if (heroId === 'volt9') {
        // Iron Man hovers cleanly off the ground
        offsetY = 0.22 + Math.sin(elapsed * 3.1 + phaseOffset) * 0.085;
        scaleY = 1;
      } else if (heroId === 'vesper' || heroId === 'riftblade') {
        // Mystics gently levitate
        offsetY = 0.12 + Math.sin(elapsed * 2.6 + phaseOffset) * 0.07;
      }

      if (animKind === 'attack' || animKind === 'ultimate') {
        const dur = animKind === 'ultimate' ? 0.56 : 0.42;
        const t = Math.min(1, animTime / dur);
        if (heroId === 'volt9') {
          // Fly up and bank forward shooting beam
          const arc = Math.sin(t * Math.PI);
          offsetY += arc * (animKind === 'ultimate' ? 1.15 : 0.72);
          offsetX += arc * 0.75;
          tiltZ = -0.18 * arc;
        } else if (heroId === 'marrow') {
          // Hulk crouch anticipation then high leap slam!
          if (t < 0.2) {
            const p = t / 0.2;
            scaleY = 1 - p * 0.16;
            scaleX = 1 + p * 0.14;
            offsetX = -0.22 * p;
          } else {
            const airT = (t - 0.2) / 0.8;
            const arc = Math.sin(airT * Math.PI);
            offsetY += arc * (animKind === 'ultimate' ? 1.95 : 1.35);
            offsetX = THREE.MathUtils.lerp(-0.22, 1.45, arc);
            scaleY = 1 + arc * 0.08;
          }
        } else if (heroId === 'kestrel') {
          // Thor rises and slams down with Mjolnir
          const arc = Math.sin(t * Math.PI);
          offsetY += arc * 1.15;
          offsetX = arc * 0.95;
          tiltZ = -0.14 * arc;
        } else if (heroId === 'vesper' || heroId === 'riftblade') {
          // Mystic rise + cast flare
          const arc = Math.sin(t * Math.PI);
          offsetY += arc * 0.55;
          scaleX = 1 + arc * 0.12;
          scaleY = 1 + arc * 0.1;
          tiltZ = -0.08 * arc;
        } else {
          // Captain America forward shield lunge
          const arc = Math.sin(t * Math.PI);
          offsetX = arc * 1.3;
          offsetY += arc * 0.28;
          tiltZ = -0.16 * arc;
        }
        if (t >= 1) animKind = 'idle';
      } else if (animKind === 'hit') {
        const t = Math.min(1, animTime / 0.34);
        const recoil = Math.sin(t * Math.PI);
        offsetX = -0.45 * recoil;
        tiltZ = 0.2 * recoil;
        scaleY = 1 - 0.1 * recoil;
        if (t >= 1) animKind = 'idle';
      } else if (animKind === 'victory') {
        offsetY += Math.abs(Math.sin(elapsed * 5.2)) * 0.26;
      }

      group.position.set(this.basePos.x + offsetX, this.basePos.y, this.basePos.z);
      spritePivot.position.set(0, offsetY, 0);
      spritePivot.rotation.z = tiltZ;
      spritePivot.scale.set(scaleX, scaleY, 1);

      // Ground contact shadow responds naturally to altitude
      const shadowScale = Math.max(0.5, 1 - offsetY * 0.28);
      floor.shadowMesh.scale.setScalar(shadowScale);
      (floor.shadowMesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0.3, 0.86 - offsetY * 0.3);

      // Animate shield halo spin
      if ((floor.shieldRing.material as THREE.MeshBasicMaterial).opacity > 0.02) {
        floor.shieldRing.rotation.z += delta * 2.2;
      }
    },
    dispose() {
      geo.dispose();
      spriteMat.dispose();
      floor.shadowMesh.geometry.dispose();
      (floor.shadowMesh.material as THREE.Material).dispose();
      floor.padRing.geometry.dispose();
      (floor.padRing.material as THREE.Material).dispose();
      floor.targetRing.geometry.dispose();
      (floor.targetRing.material as THREE.Material).dispose();
      floor.ultRing.geometry.dispose();
      (floor.ultRing.material as THREE.Material).dispose();
      floor.shieldRing.geometry.dispose();
      (floor.shieldRing.material as THREE.Material).dispose();
    },
  };

  return char;
}

export async function createHD2DBoss(
  bossId: string,
  phaseSprites: readonly [string, string, string],
  shadowTexture: THREE.Texture
): Promise<HD2DCharacter> {
  const [p1, p2, p3] = await Promise.all([
    loadCrispSvgTexture(phaseSprites[0], 672, 800),
    loadCrispSvgTexture(phaseSprites[1], 672, 800),
    loadCrispSvgTexture(phaseSprites[2], 672, 800),
  ]);

  const height = 2.82;
  const width = height * (420 / 500);

  const group = new THREE.Group();
  group.userData = { entityType: 'boss', bossId };

  const spritePivot = new THREE.Group();
  const geo = new THREE.PlaneGeometry(width, height);
  geo.translate(0, height * 0.5, 0);

  const spriteMat = new THREE.MeshBasicMaterial({
    map: p1,
    transparent: true,
    alphaTest: 0.04,
    side: THREE.DoubleSide,
  });

  const spriteMesh = new THREE.Mesh(geo, spriteMat);
  spriteMesh.renderOrder = 6;

  // Backlit Doom sorcery ring behind his cloak
  const auraGeo = new THREE.RingGeometry(1.15, 1.38, 36);
  const auraMat = new THREE.MeshBasicMaterial({
    color: 0x10b981,
    transparent: true,
    opacity: 0.55,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const bossAuraPlane = new THREE.Mesh(auraGeo, auraMat);
  bossAuraPlane.position.set(0, height * 0.55, -0.15);

  spritePivot.add(bossAuraPlane, spriteMesh);
  group.add(spritePivot);

  const floor = createFloorVisuals(shadowTexture, 0x10b981, width * 0.48);
  floor.shieldRing.position.y = 1.15;
  floor.shieldRing.scale.setScalar(1.25);
  group.add(floor.shadowMesh, floor.padRing, floor.targetRing, floor.ultRing, floor.shieldRing);

  let animKind: HD2DAnimKind = 'idle';
  let animTime = 0;
  let flashTimer = 0;

  const boss: HD2DCharacter = {
    kind: 'boss',
    id: bossId,
    group,
    spritePivot,
    spriteMesh,
    spriteMat,
    ...floor,
    bossPhaseTextures: [p1, p2, p3],
    bossAuraPlane,
    basePos: new THREE.Vector3(),
    alive: true,
    triggerAnim(next: HD2DAnimKind) {
      if (next === 'hit') flashTimer = 0.16;
      animKind = next;
      animTime = 0;
    },
    setBossPhase(phase: 1 | 2 | 3) {
      const tex = phase === 1 ? p1 : phase === 2 ? p2 : p3;
      if (spriteMat.map !== tex) {
        spriteMat.map = tex;
        spriteMat.needsUpdate = true;
      }
      const colorHex = phase === 1 ? 0x10b981 : phase === 2 ? 0xa855f7 : 0xf43f5e;
      auraMat.color.setHex(colorHex);
      (floor.padRing.material as THREE.MeshBasicMaterial).color.setHex(colorHex);
      (floor.shieldRing.material as THREE.MeshBasicMaterial).color.setHex(colorHex);
    },
    update(delta: number, elapsed: number, camera: THREE.Camera) {
      spritePivot.lookAt(camera.position.x, group.position.y + 0.2, camera.position.z);

      if (flashTimer > 0) {
        flashTimer = Math.max(0, flashTimer - delta);
        spriteMat.color.setHex(0xff9999);
      } else if (!this.alive) {
        spriteMat.color.setHex(0x64748b);
      } else {
        spriteMat.color.setHex(0xffffff);
      }

      if (!this.alive || animKind === 'defeat') {
        spritePivot.position.set(0, -0.25, 0);
        spritePivot.rotation.z = 0.85;
        spritePivot.scale.set(0.92, 0.85, 1);
        spriteMat.opacity = 0.4;
        auraMat.opacity = 0;
        return;
      }

      spriteMat.opacity = 1;
      auraMat.opacity = 0.45 + Math.sin(elapsed * 3.0) * 0.15;
      bossAuraPlane.rotation.z += delta * 0.8;

      animTime += delta;
      let offsetX = 0;
      let offsetY = 0.08 + Math.sin(elapsed * 1.9) * 0.06;
      let scaleX = 1;
      let scaleY = 1 + Math.sin(elapsed * 1.9) * 0.018;
      let tiltZ = 0;

      if (animKind === 'attack' || animKind === 'ultimate') {
        const t = Math.min(1, animTime / 0.46);
        const arc = Math.sin(t * Math.PI);
        offsetX = -1.05 * arc;
        offsetY += 0.35 * arc;
        scaleX = 1 + 0.08 * arc;
        scaleY = 1 + 0.08 * arc;
        if (t >= 1) animKind = 'idle';
      } else if (animKind === 'hit') {
        const t = Math.min(1, animTime / 0.3);
        const recoil = Math.sin(t * Math.PI);
        offsetX = 0.42 * recoil;
        tiltZ = -0.14 * recoil;
        scaleY = 1 - 0.09 * recoil;
        if (t >= 1) animKind = 'idle';
      }

      group.position.set(this.basePos.x + offsetX, this.basePos.y, this.basePos.z);
      spritePivot.position.set(0, offsetY, 0);
      spritePivot.rotation.z = tiltZ;
      spritePivot.scale.set(scaleX, scaleY, 1);

      if ((floor.shieldRing.material as THREE.MeshBasicMaterial).opacity > 0.02) {
        floor.shieldRing.rotation.z -= delta * 1.8;
      }
    },
    dispose() {
      geo.dispose();
      spriteMat.dispose();
      auraGeo.dispose();
      auraMat.dispose();
      floor.shadowMesh.geometry.dispose();
      (floor.shadowMesh.material as THREE.Material).dispose();
      floor.padRing.geometry.dispose();
      (floor.padRing.material as THREE.Material).dispose();
      floor.targetRing.geometry.dispose();
      (floor.targetRing.material as THREE.Material).dispose();
      floor.ultRing.geometry.dispose();
      (floor.ultRing.material as THREE.Material).dispose();
      floor.shieldRing.geometry.dispose();
      (floor.shieldRing.material as THREE.Material).dispose();
    },
  };

  return boss;
}
