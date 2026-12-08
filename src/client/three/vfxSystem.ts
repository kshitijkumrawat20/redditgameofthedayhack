import * as THREE from 'three';
import { createSoftGlowParticleTexture } from './hd2dTextures';

type ActiveBeam = {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
};

type ActiveRing = {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
  endScale: number;
};

type ActiveProjectile = {
  mesh: THREE.Mesh;
  start: THREE.Vector3;
  end: THREE.Vector3;
  life: number;
  maxLife: number;
  boomerang: boolean;
};

type ParticleSlot = {
  active: boolean;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
};

export type VfxSystem3D = {
  group: THREE.Group;
  spawnBeam: (from: THREE.Vector3, to: THREE.Vector3, colorHex: string, radius?: number) => void;
  spawnLightning: (target: THREE.Vector3, colorHex?: string) => void;
  spawnShockwave: (at: THREE.Vector3, colorHex: string, endScale?: number) => void;
  spawnShieldBoomerang: (from: THREE.Vector3, to: THREE.Vector3) => void;
  spawnChaosOrb: (from: THREE.Vector3, to: THREE.Vector3, colorHex: string) => void;
  spawnPortalRing: (at: THREE.Vector3, colorHex?: string) => void;
  spawnBurst: (at: THREE.Vector3, colorHex: string, count?: number, speed?: number) => void;
  spawnPillar: (at: THREE.Vector3, colorHex: string) => void;
  update: (delta: number) => void;
  dispose: () => void;
};

export function createVfxSystem3D(): VfxSystem3D {
  const group = new THREE.Group();
  const beams: ActiveBeam[] = [];
  const rings: ActiveRing[] = [];
  const projectiles: ActiveProjectile[] = [];

  // Shared geometries for pooled rings/beams/projectiles
  const beamGeo = new THREE.CylinderGeometry(1, 1, 1, 8);
  beamGeo.rotateX(Math.PI / 2);

  const ringGeo = new THREE.TorusGeometry(0.7, 0.075, 8, 24);
  const shieldProjGeo = new THREE.CylinderGeometry(0.45, 0.45, 0.06, 20);
  const orbProjGeo = new THREE.SphereGeometry(0.24, 10, 10);
  const pillarGeo = new THREE.CylinderGeometry(0.48, 0.88, 9, 16, 1, true);

  // Pooled GPU points particle system (180 particles, zero per-frame allocations)
  const MAX_PARTICLES = 180;
  const positions = new Float32Array(MAX_PARTICLES * 3);
  const colors = new Float32Array(MAX_PARTICLES * 3);
  const particles: ParticleSlot[] = [];

  for (let i = 0; i < MAX_PARTICLES; i++) {
    positions[i * 3 + 1] = -999;
    particles.push({
      active: false,
      pos: new THREE.Vector3(0, -999, 0),
      vel: new THREE.Vector3(),
      life: 0,
      maxLife: 0.5,
    });
  }

  const pGeo = new THREE.BufferGeometry();
  pGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  pGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const glowTex = createSoftGlowParticleTexture();
  const pMat = new THREE.PointsMaterial({
    size: 0.34,
    map: glowTex,
    vertexColors: true,
    transparent: true,
    opacity: 0.95,
    alphaTest: 0.01,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const pointsMesh = new THREE.Points(pGeo, pMat);
  pointsMesh.frustumCulled = false;
  group.add(pointsMesh);

  const tmpColor = new THREE.Color();

  const spawnBurst = (at: THREE.Vector3, colorHex: string, count = 26, speed = 5.5): void => {
    tmpColor.set(colorHex);
    let spawned = 0;
    for (let i = 0; i < MAX_PARTICLES && spawned < count; i++) {
      const slot = particles[i]!;
      if (slot.active) continue;
      slot.active = true;
      slot.pos.copy(at);
      const theta = Math.random() * Math.PI * 2;
      const up = 0.25 + Math.random() * 0.9;
      const spd = speed * (0.45 + Math.random() * 0.75);
      slot.vel.set(Math.cos(theta) * spd, up * spd, Math.sin(theta) * spd);
      slot.life = 0;
      slot.maxLife = 0.35 + Math.random() * 0.35;

      colors[i * 3] = tmpColor.r;
      colors[i * 3 + 1] = tmpColor.g;
      colors[i * 3 + 2] = tmpColor.b;
      spawned += 1;
    }
    pGeo.attributes.color!.needsUpdate = true;
  };

  const spawnBeam = (
    from: THREE.Vector3,
    to: THREE.Vector3,
    colorHex: string,
    radius = 0.14
  ): void => {
    const dist = from.distanceTo(to);
    if (dist < 0.05) return;
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
    });
    const mesh = new THREE.Mesh(beamGeo, mat);
    mesh.position.copy(from).lerp(to, 0.5);
    mesh.scale.set(radius, radius, dist);
    mesh.lookAt(to);
    group.add(mesh);
    beams.push({ mesh, life: 0, maxLife: 0.26 });
    spawnBurst(to, colorHex, 20, 4.5);
  };

  const spawnLightning = (target: THREE.Vector3, colorHex = '#38bdf8'): void => {
    const skyTop = new THREE.Vector3(target.x + 0.6, target.y + 8.5, target.z - 0.5);
    const mid1 = new THREE.Vector3(target.x - 0.55, target.y + 5.2, target.z + 0.35);
    const mid2 = new THREE.Vector3(target.x + 0.4, target.y + 2.5, target.z - 0.25);
    spawnBeam(skyTop, mid1, '#e0f2fe', 0.13);
    spawnBeam(mid1, mid2, colorHex, 0.16);
    spawnBeam(mid2, target, '#ffffff', 0.18);
    spawnShockwave(new THREE.Vector3(target.x, 0.12, target.z), colorHex, 3.2);
  };

  const spawnShockwave = (at: THREE.Vector3, colorHex: string, endScale = 3.6): void => {
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
    });
    const mesh = new THREE.Mesh(ringGeo, mat);
    mesh.rotation.x = Math.PI / 2;
    mesh.position.copy(at);
    mesh.scale.setScalar(0.35);
    group.add(mesh);
    rings.push({ mesh, life: 0, maxLife: 0.42, endScale });
  };

  const spawnPortalRing = (at: THREE.Vector3, colorHex = '#f59e0b'): void => {
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
    });
    const mesh = new THREE.Mesh(ringGeo, mat);
    mesh.position.copy(at);
    mesh.rotation.y = Math.PI * 0.4;
    mesh.scale.setScalar(0.5);
    group.add(mesh);
    rings.push({ mesh, life: 0, maxLife: 0.46, endScale: 2.8 });
  };

  const spawnPillar = (at: THREE.Vector3, colorHex: string): void => {
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.34,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const mesh = new THREE.Mesh(pillarGeo, mat);
    mesh.position.set(at.x, 4.5, at.z - 0.15);
    group.add(mesh);
    beams.push({ mesh, life: 0, maxLife: 0.42 });
    spawnShockwave(new THREE.Vector3(at.x, 0.12, at.z), colorHex, 3.8);
    spawnBurst(at, colorHex, 34, 6.5);
  };

  const spawnShieldBoomerang = (from: THREE.Vector3, to: THREE.Vector3): void => {
    const mat = new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0x3b82f6,
      emissiveIntensity: 0.65,
      metalness: 0.8,
      roughness: 0.25,
    });
    const mesh = new THREE.Mesh(shieldProjGeo, mat);
    mesh.position.copy(from);
    group.add(mesh);
    projectiles.push({ mesh, start: from.clone(), end: to.clone(), life: 0, maxLife: 0.36, boomerang: true });
  };

  const spawnChaosOrb = (from: THREE.Vector3, to: THREE.Vector3, colorHex: string): void => {
    const mat = new THREE.MeshBasicMaterial({ color: colorHex });
    const mesh = new THREE.Mesh(orbProjGeo, mat);
    mesh.position.copy(from);
    group.add(mesh);
    projectiles.push({ mesh, start: from.clone(), end: to.clone(), life: 0, maxLife: 0.28, boomerang: false });
  };

  return {
    group,
    spawnBeam,
    spawnLightning,
    spawnShockwave,
    spawnShieldBoomerang,
    spawnChaosOrb,
    spawnPortalRing,
    spawnBurst,
    spawnPillar,
    update(delta: number) {
      // Beams
      for (let i = beams.length - 1; i >= 0; i--) {
        const b = beams[i]!;
        b.life += delta;
        const t = b.life / b.maxLife;
        if (t >= 1) {
          group.remove(b.mesh);
          (b.mesh.material as THREE.Material).dispose();
          beams.splice(i, 1);
        } else {
          (b.mesh.material as THREE.MeshBasicMaterial).opacity = 1 - t;
        }
      }

      // Shockwave Rings
      for (let i = rings.length - 1; i >= 0; i--) {
        const r = rings[i]!;
        r.life += delta;
        const t = r.life / r.maxLife;
        if (t >= 1) {
          group.remove(r.mesh);
          (r.mesh.material as THREE.Material).dispose();
          rings.splice(i, 1);
        } else {
          r.mesh.scale.setScalar(0.35 + (r.endScale - 0.35) * t);
          (r.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - t) * 0.9;
        }
      }

      // Projectiles (Shield boomerang + Chaos orb)
      for (let i = projectiles.length - 1; i >= 0; i--) {
        const p = projectiles[i]!;
        p.life += delta;
        const t = p.life / p.maxLife;
        if (t >= 1) {
          group.remove(p.mesh);
          (p.mesh.material as THREE.Material).dispose();
          projectiles.splice(i, 1);
        } else {
          const arc = p.boomerang ? 1 - Math.abs(t * 2 - 1) : t;
          p.mesh.position.lerpVectors(p.start, p.end, arc);
          p.mesh.position.y += Math.sin(t * Math.PI) * 0.45;
          p.mesh.rotation.y += delta * 18;
          if (!p.boomerang && t > 0.85) {
            spawnBurst(p.end, '#f43f5e', 16, 4.5);
          }
        }
      }

      // GPU Particles
      let dirty = false;
      for (let i = 0; i < MAX_PARTICLES; i++) {
        const slot = particles[i]!;
        if (!slot.active) continue;
        dirty = true;
        slot.life += delta;
        if (slot.life >= slot.maxLife) {
          slot.active = false;
          positions[i * 3 + 1] = -999;
        } else {
          slot.vel.y -= 9.5 * delta;
          slot.pos.addScaledVector(slot.vel, delta);
          positions[i * 3] = slot.pos.x;
          positions[i * 3 + 1] = slot.pos.y;
          positions[i * 3 + 2] = slot.pos.z;
        }
      }
      if (dirty) {
        pGeo.attributes.position!.needsUpdate = true;
      }
    },
    dispose() {
      beamGeo.dispose();
      ringGeo.dispose();
      shieldProjGeo.dispose();
      orbProjGeo.dispose();
      pillarGeo.dispose();
      pGeo.dispose();
      pMat.dispose();
      glowTex.dispose();
      for (const b of beams) (b.mesh.material as THREE.Material).dispose();
      for (const r of rings) (r.mesh.material as THREE.Material).dispose();
      for (const p of projectiles) (p.mesh.material as THREE.Material).dispose();
    },
  };
}
