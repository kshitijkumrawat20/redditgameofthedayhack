import * as THREE from 'three';
import type { HeroId, HeroPosition } from '../../shared/incursion/types';
import { cloneRiggedCharacter, type LoadedHeroRig } from './assetLoader';

export type CharacterAnimState = 'idle' | 'attack' | 'ultimate' | 'hit' | 'victory' | 'defeat';

export type AnimatedCharacter3D = {
  kind: 'hero' | 'boss';
  id: string;
  group: THREE.Group;
  modelRoot: THREE.Object3D;
  mixer: THREE.AnimationMixer;
  actions: Record<CharacterAnimState, THREE.AnimationAction>;
  currentState: CharacterAnimState;
  shieldMesh: THREE.Mesh;
  targetRing: THREE.Mesh;
  ultAura: THREE.Mesh;
  positionPad: THREE.Mesh;
  bossOrbitalRings?: THREE.Group;
  capeMesh?: THREE.Mesh;
  handLAnchor?: THREE.Object3D;
  handRAnchor?: THREE.Object3D;
  basePos: THREE.Vector3;
  baseScale: number;
  baseRotY: number;
  position?: HeroPosition;
  update: (delta: number, elapsed: number) => void;
  playAnim: (state: CharacterAnimState, durationReturn?: boolean) => void;
  setBossPhaseVisuals?: (phase: 1 | 2 | 3) => void;
};

type HeroVisualSpec = {
  mainColor: number;
  jointColor: number;
  emissiveColor: number;
  metalness: number;
  roughness: number;
  scale: number;
  widthScale: number;
  idleClip: string;
  attackClip: string;
  ultClip: string;
};

const HERO_SPECS: Record<HeroId, HeroVisualSpec> = {
  volt9: {
    mainColor: 0xb91c1c, // Iron Man crimson armor
    jointColor: 0xf59e0b, // Gold titanium joints
    emissiveColor: 0x38bdf8,
    metalness: 0.78,
    roughness: 0.24,
    scale: 1.04,
    widthScale: 1.02,
    idleClip: 'Idle_Loop',
    attackClip: 'Pistol_Shoot',
    ultClip: 'Spell_Simple_Shoot',
  },
  kestrel: {
    mainColor: 0x1e293b, // Asgardian dark plate
    jointColor: 0x94a3b8, // Silver mail
    emissiveColor: 0x38bdf8,
    metalness: 0.65,
    roughness: 0.32,
    scale: 1.07,
    widthScale: 1.08,
    idleClip: 'Sword_Idle',
    attackClip: 'Sword_Attack',
    ultClip: 'Jump_Start',
  },
  marrow: {
    mainColor: 0x16a34a, // Hulk gamma green
    jointColor: 0x7e22ce, // Torn purple shorts accent
    emissiveColor: 0x4ade80,
    metalness: 0.12,
    roughness: 0.62,
    scale: 1.24,
    widthScale: 1.32,
    idleClip: 'Idle_Loop',
    attackClip: 'Punch_Cross',
    ultClip: 'Jump_Start',
  },
  vesper: {
    mainColor: 0x1d4ed8, // Strange mystic navy robes
    jointColor: 0xd97706, // Sanctum gold sash
    emissiveColor: 0xfbbf24,
    metalness: 0.25,
    roughness: 0.55,
    scale: 1.02,
    widthScale: 0.98,
    idleClip: 'Spell_Simple_Idle_Loop',
    attackClip: 'Spell_Simple_Shoot',
    ultClip: 'Spell_Simple_Shoot',
  },
  solaris: {
    mainColor: 0x1d4ed8, // Captain America star suit
    jointColor: 0xdc2626, // Red tactical stripes/gloves
    emissiveColor: 0x60a5fa,
    metalness: 0.35,
    roughness: 0.45,
    scale: 1.05,
    widthScale: 1.06,
    idleClip: 'Sword_Idle',
    attackClip: 'Punch_Cross',
    ultClip: 'Interact',
  },
  riftblade: {
    mainColor: 0x9f1239, // Scarlet Witch deep crimson
    jointColor: 0xf43f5e, // Chaos trim
    emissiveColor: 0xfb7185,
    metalness: 0.22,
    roughness: 0.48,
    scale: 1.0,
    widthScale: 0.93,
    idleClip: 'Spell_Simple_Idle_Loop',
    attackClip: 'Spell_Simple_Shoot',
    ultClip: 'Spell_Simple_Shoot',
  },
};

function findClip(animations: THREE.AnimationClip[], name: string): THREE.AnimationClip {
  return (
    animations.find((a) => a.name === name) ??
    animations.find((a) => a.name === 'Idle_Loop') ??
    animations[0]!
  );
}

function attachHeroEquipment(
  heroId: HeroId,
  modelRoot: THREE.Object3D
): { capeMesh?: THREE.Mesh; handLAnchor?: THREE.Object3D; handRAnchor?: THREE.Object3D } {
  const head = modelRoot.getObjectByName('DEF-head');
  const chest = modelRoot.getObjectByName('DEF-spine.003');
  const hips = modelRoot.getObjectByName('DEF-hips');
  const handL = modelRoot.getObjectByName('DEF-hand.L');
  const handR = modelRoot.getObjectByName('DEF-hand.R');
  const shoulderL = modelRoot.getObjectByName('DEF-upper_arm.L');
  const shoulderR = modelRoot.getObjectByName('DEF-upper_arm.R');

  let capeMesh: THREE.Mesh | undefined;

  if (heroId === 'volt9') {
    // Iron Man: glowing chest Arc Reactor + gold faceplate visor + shoulder pauldrons + repulsor palms
    if (chest) {
      const reactorRing = new THREE.Mesh(
        new THREE.TorusGeometry(0.11, 0.024, 8, 18),
        new THREE.MeshStandardMaterial({
          color: 0xe0f2fe,
          emissive: 0x38bdf8,
          emissiveIntensity: 2.2,
        })
      );
      reactorRing.position.set(0, 0.11, 0.14);
      chest.add(reactorRing);

      const reactorCore = new THREE.Mesh(
        new THREE.SphereGeometry(0.065, 10, 10),
        new THREE.MeshBasicMaterial({ color: 0x7dd3fc })
      );
      reactorCore.position.set(0, 0.11, 0.14);
      chest.add(reactorCore);
    }
    if (head) {
      const faceplate = new THREE.Mesh(
        new THREE.BoxGeometry(0.22, 0.23, 0.09),
        new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.85, roughness: 0.2 })
      );
      faceplate.position.set(0, 0.1, 0.1);
      head.add(faceplate);

      const visor = new THREE.Mesh(
        new THREE.BoxGeometry(0.18, 0.045, 0.04),
        new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
      );
      visor.position.set(0, 0.13, 0.138);
      head.add(visor);
    }
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.85, roughness: 0.22 });
    if (shoulderL) {
      const pL = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), goldMat);
      pL.scale.set(1.2, 0.8, 1.1);
      shoulderL.add(pL);
    }
    if (shoulderR) {
      const pR = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), goldMat);
      pR.scale.set(1.2, 0.8, 1.1);
      shoulderR.add(pR);
    }
  } else if (heroId === 'kestrel') {
    // Thor: Winged silver helmet + red Asgardian cape + Mjolnir hammer in hand.R
    if (head) {
      const wingMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.8, roughness: 0.25 });
      const wL = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.22, 4), wingMat);
      wL.position.set(0.16, 0.18, 0);
      wL.rotation.z = -0.6;
      const wR = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.22, 4), wingMat);
      wR.position.set(-0.16, 0.18, 0);
      wR.rotation.z = 0.6;
      head.add(wL, wR);
    }
    if (chest) {
      const capeGeo = new THREE.BoxGeometry(0.54, 1.15, 0.04);
      capeMesh = new THREE.Mesh(
        capeGeo,
        new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.75, side: THREE.DoubleSide })
      );
      capeMesh.position.set(0, -0.38, -0.18);
      capeMesh.rotation.x = 0.16;
      chest.add(capeMesh);
    }
    if (handR) {
      const hammer = new THREE.Group();
      const shaft = new THREE.Mesh(
        new THREE.CylinderGeometry(0.03, 0.03, 0.56, 8),
        new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.7 })
      );
      shaft.position.y = 0.22;
      const headBlock = new THREE.Mesh(
        new THREE.BoxGeometry(0.24, 0.18, 0.32),
        new THREE.MeshStandardMaterial({
          color: 0x94a3b8,
          emissive: 0x38bdf8,
          emissiveIntensity: 0.65,
          metalness: 0.88,
          roughness: 0.2,
        })
      );
      headBlock.position.y = 0.48;
      hammer.add(shaft, headBlock);
      hammer.rotation.x = Math.PI * 0.45;
      handR.add(hammer);
    }
  } else if (heroId === 'marrow') {
    // Hulk: Purple shredded shorts skirt + massive brute fists
    if (hips) {
      const shorts = new THREE.Mesh(
        new THREE.CylinderGeometry(0.25, 0.28, 0.34, 10),
        new THREE.MeshStandardMaterial({ color: 0x6b21a8, roughness: 0.8 })
      );
      shorts.position.set(0, -0.05, 0);
      hips.add(shorts);
    }
    const fistMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.55 });
    if (handL) {
      const fL = new THREE.Mesh(new THREE.DodecahedronGeometry(0.145, 0), fistMat);
      handL.add(fL);
    }
    if (handR) {
      const fR = new THREE.Mesh(new THREE.DodecahedronGeometry(0.145, 0), fistMat);
      handR.add(fR);
    }
  } else if (heroId === 'vesper') {
    // Doctor Strange: Cloak of Levitation + Eye of Agamotto + twin Eldritch Mandala spell rings
    if (chest) {
      const eye = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.085, 0),
        new THREE.MeshStandardMaterial({
          color: 0xfbbf24,
          emissive: 0x10b981,
          emissiveIntensity: 1.7,
          metalness: 0.85,
        })
      );
      eye.position.set(0, 0.12, 0.14);
      chest.add(eye);

      capeMesh = new THREE.Mesh(
        new THREE.BoxGeometry(0.6, 1.18, 0.045),
        new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.65, side: THREE.DoubleSide })
      );
      capeMesh.position.set(0, -0.36, -0.17);
      capeMesh.rotation.x = 0.18;
      chest.add(capeMesh);

      const collar = new THREE.Mesh(
        new THREE.TorusGeometry(0.2, 0.05, 8, 16, Math.PI * 1.2),
        new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0x7f1d1d, roughness: 0.5 })
      );
      collar.position.set(0, 0.24, -0.06);
      collar.rotation.x = Math.PI * 0.45;
      collar.rotation.z = -Math.PI * 0.1;
      chest.add(collar);
    }
    const mandalaMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b, side: THREE.DoubleSide });
    if (handL) {
      const mL = new THREE.Mesh(new THREE.RingGeometry(0.18, 0.24, 16), mandalaMat);
      mL.position.set(0, 0.08, 0.1);
      handL.add(mL);
    }
    if (handR) {
      const mR = new THREE.Mesh(new THREE.RingGeometry(0.18, 0.24, 16), mandalaMat);
      mR.position.set(0, 0.08, 0.1);
      handR.add(mR);
    }
  } else if (heroId === 'solaris') {
    // Captain America: Star chest emblem + Vibranium Shield on hand.L
    if (chest) {
      const star = new THREE.Mesh(
        new THREE.CylinderGeometry(0.1, 0.1, 0.03, 5),
        new THREE.MeshStandardMaterial({ color: 0xf8fafc, emissive: 0x38bdf8, emissiveIntensity: 0.4 })
      );
      star.rotation.x = Math.PI / 2;
      star.position.set(0, 0.1, 0.14);
      chest.add(star);
    }
    if (handL) {
      const shield = new THREE.Group();
      const outerRed = new THREE.Mesh(
        new THREE.CylinderGeometry(0.42, 0.42, 0.045, 24),
        new THREE.MeshStandardMaterial({ color: 0xdc2626, metalness: 0.7, roughness: 0.25 })
      );
      const midWhite = new THREE.Mesh(
        new THREE.CylinderGeometry(0.31, 0.31, 0.052, 24),
        new THREE.MeshStandardMaterial({ color: 0xf8fafc, metalness: 0.7, roughness: 0.25 })
      );
      const innerBlue = new THREE.Mesh(
        new THREE.CylinderGeometry(0.19, 0.19, 0.06, 20),
        new THREE.MeshStandardMaterial({ color: 0x1d4ed8, metalness: 0.75, roughness: 0.25 })
      );
      const starDisc = new THREE.Mesh(
        new THREE.CylinderGeometry(0.1, 0.1, 0.068, 5),
        new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0x60a5fa, emissiveIntensity: 0.5 })
      );
      shield.add(outerRed, midWhite, innerBlue, starDisc);
      shield.rotation.z = Math.PI / 2;
      shield.position.set(0.12, 0, 0.08);
      handL.add(shield);
    }
  } else if (heroId === 'riftblade') {
    // Scarlet Witch: Chaos Crown tiara + hovering Chaos Hex orbs on hands
    if (head) {
      const crownMat = new THREE.MeshStandardMaterial({
        color: 0xe11d48,
        emissive: 0xbe123c,
        emissiveIntensity: 0.9,
        metalness: 0.5,
      });
      const brow = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.06, 0.05), crownMat);
      brow.position.set(0, 0.18, 0.11);
      const hornL = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.2, 4), crownMat);
      hornL.position.set(0.1, 0.28, 0.11);
      hornL.rotation.z = -0.22;
      const hornR = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.2, 4), crownMat);
      hornR.position.set(-0.1, 0.28, 0.11);
      hornR.rotation.z = 0.22;
      head.add(brow, hornL, hornR);
    }
    const orbMat = new THREE.MeshBasicMaterial({ color: 0xf43f5e });
    if (handL) {
      const oL = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 10), orbMat);
      handL.add(oL);
    }
    if (handR) {
      const oR = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 10), orbMat);
      handR.add(oR);
    }
  }

  return {
    ...(capeMesh ? { capeMesh } : {}),
    ...(handL ? { handLAnchor: handL } : {}),
    ...(handR ? { handRAnchor: handR } : {}),
  };
}

function makeClipActionMap(
  mixer: THREE.AnimationMixer,
  animations: THREE.AnimationClip[],
  idleName: string,
  attackName: string,
  ultName: string
): Record<CharacterAnimState, THREE.AnimationAction> {
  const idle = mixer.clipAction(findClip(animations, idleName));
  const attack = mixer.clipAction(findClip(animations, attackName));
  const ultimate = mixer.clipAction(findClip(animations, ultName));
  const hit = mixer.clipAction(findClip(animations, 'Hit_Chest'));
  const victory = mixer.clipAction(findClip(animations, 'Interact'));
  const defeat = mixer.clipAction(findClip(animations, 'Death01'));

  attack.setLoop(THREE.LoopOnce, 1);
  attack.clampWhenFinished = true;
  ultimate.setLoop(THREE.LoopOnce, 1);
  ultimate.clampWhenFinished = true;
  hit.setLoop(THREE.LoopOnce, 1);
  hit.clampWhenFinished = true;
  defeat.setLoop(THREE.LoopOnce, 1);
  defeat.clampWhenFinished = true;

  idle.play();

  return { idle, attack, ultimate, hit, victory, defeat };
}

function applyCharacterMaterials(
  modelRoot: THREE.Object3D,
  mainColor: number,
  jointColor: number,
  emissiveColor: number,
  metalness: number,
  roughness: number
): void {
  modelRoot.traverse((obj) => {
    if (obj instanceof THREE.SkinnedMesh || obj instanceof THREE.Mesh) {
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      const nextMats = mats.map((m) => {
        const isJoint = m && typeof m.name === 'string' && m.name.toLowerCase().includes('joint');
        return new THREE.MeshStandardMaterial({
          color: isJoint ? jointColor : mainColor,
          emissive: isJoint ? emissiveColor : 0x000000,
          emissiveIntensity: isJoint ? 0.22 : 0.06,
          metalness,
          roughness,
        });
      });
      obj.material = Array.isArray(obj.material) ? nextMats : nextMats[0]!;
    }
  });
}

function attachSharedStageRings(
  group: THREE.Group,
  primaryHex: string,
  ringRadius: number
): { shieldMesh: THREE.Mesh; targetRing: THREE.Mesh; ultAura: THREE.Mesh; positionPad: THREE.Mesh } {
  const positionPad = new THREE.Mesh(
    new THREE.RingGeometry(ringRadius * 0.72, ringRadius * 0.92, 24),
    new THREE.MeshBasicMaterial({
      color: primaryHex,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
    })
  );
  positionPad.rotation.x = -Math.PI / 2;
  positionPad.position.y = 0.03;
  group.add(positionPad);

  const targetRing = new THREE.Mesh(
    new THREE.RingGeometry(ringRadius * 0.98, ringRadius * 1.18, 24),
    new THREE.MeshBasicMaterial({
      color: 0xef4444,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
    })
  );
  targetRing.rotation.x = -Math.PI / 2;
  targetRing.position.y = 0.05;
  group.add(targetRing);

  const ultAura = new THREE.Mesh(
    new THREE.TorusGeometry(ringRadius * 0.78, 0.045, 8, 24),
    new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      transparent: true,
      opacity: 0,
    })
  );
  ultAura.rotation.x = Math.PI / 2;
  ultAura.position.y = 0.25;
  group.add(ultAura);

  const shieldMesh = new THREE.Mesh(
    new THREE.SphereGeometry(ringRadius * 1.12, 18, 14),
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    })
  );
  shieldMesh.position.y = 0.95;
  group.add(shieldMesh);

  return { shieldMesh, targetRing, ultAura, positionPad };
}

export function createHeroCharacter3D(
  heroId: HeroId,
  baseRig: LoadedHeroRig,
  position: HeroPosition,
  primaryColorHex: string
): AnimatedCharacter3D {
  const spec = HERO_SPECS[heroId];
  const group = new THREE.Group();
  group.userData = { entityType: 'hero', heroId };

  const modelRoot = cloneRiggedCharacter(baseRig);
  modelRoot.scale.set(spec.scale * spec.widthScale, spec.scale, spec.scale * spec.widthScale);
  applyCharacterMaterials(
    modelRoot,
    spec.mainColor,
    spec.jointColor,
    spec.emissiveColor,
    spec.metalness,
    spec.roughness
  );
  const { capeMesh, handLAnchor, handRAnchor } = attachHeroEquipment(heroId, modelRoot);
  group.add(modelRoot);

  const rings = attachSharedStageRings(group, primaryColorHex, 0.78);
  const mixer = new THREE.AnimationMixer(modelRoot);
  const actions = makeClipActionMap(
    mixer,
    baseRig.animations,
    spec.idleClip,
    spec.attackClip,
    spec.ultClip
  );

  const char: AnimatedCharacter3D = {
    kind: 'hero',
    id: heroId,
    group,
    modelRoot,
    mixer,
    actions,
    currentState: 'idle',
    ...rings,
    ...(capeMesh ? { capeMesh } : {}),
    ...(handLAnchor ? { handLAnchor } : {}),
    ...(handRAnchor ? { handRAnchor } : {}),
    basePos: new THREE.Vector3(),
    baseScale: spec.scale,
    baseRotY: Math.PI * 0.42,
    position,
    update(delta: number, elapsed: number) {
      mixer.update(delta);
      if (capeMesh) {
        capeMesh.rotation.x = 0.18 + Math.sin(elapsed * 3.4) * 0.08;
      }
      if (rings.shieldMesh.material instanceof THREE.MeshBasicMaterial && rings.shieldMesh.material.opacity > 0.01) {
        rings.shieldMesh.rotation.y += delta * 1.1;
      }
    },
    playAnim(nextState: CharacterAnimState, returnToIdle = true) {
      if (this.currentState === 'defeat' && nextState !== 'idle') return;
      const prevAction = actions[this.currentState];
      const nextAction = actions[nextState];
      if (!nextAction) return;
      this.currentState = nextState;
      nextAction.reset();
      nextAction.play();
      if (prevAction && prevAction !== nextAction) {
        nextAction.crossFadeFrom(prevAction, 0.14, true);
      }
      if (returnToIdle && (nextState === 'attack' || nextState === 'ultimate' || nextState === 'hit')) {
        const dur = Math.min(0.85, Math.max(0.42, nextAction.getClip().duration * 0.85));
        setTimeout(() => {
          if (this.currentState === nextState) {
            this.playAnim('idle', false);
          }
        }, dur * 1000);
      }
    },
  };

  group.rotation.y = char.baseRotY;
  return char;
}

export function createDoomBossCharacter3D(
  bossId: string,
  baseRig: LoadedHeroRig
): AnimatedCharacter3D {
  const group = new THREE.Group();
  group.userData = { entityType: 'boss', bossId };

  const modelRoot = cloneRiggedCharacter(baseRig);
  const bossScale = 1.48;
  modelRoot.scale.set(bossScale * 1.08, bossScale, bossScale * 1.08);
  applyCharacterMaterials(modelRoot, 0x334155, 0x10b981, 0x10b981, 0.82, 0.26);

  const head = modelRoot.getObjectByName('DEF-head');
  const chest = modelRoot.getObjectByName('DEF-spine.003');
  const shoulderL = modelRoot.getObjectByName('DEF-upper_arm.L');
  const shoulderR = modelRoot.getObjectByName('DEF-upper_arm.R');
  const handL = modelRoot.getObjectByName('DEF-hand.L');
  const handR = modelRoot.getObjectByName('DEF-hand.R');

  if (head) {
    // Doctor Doom sculpted iron mask, menacing emerald eyes & hooded Latverian cowl
    const mask = new THREE.Mesh(
      new THREE.BoxGeometry(0.23, 0.25, 0.11),
      new THREE.MeshStandardMaterial({ color: 0xd1d5db, metalness: 0.92, roughness: 0.18 })
    );
    mask.position.set(0, 0.1, 0.1);
    const eyes = new THREE.Mesh(
      new THREE.BoxGeometry(0.17, 0.036, 0.045),
      new THREE.MeshBasicMaterial({ color: 0x34d399 })
    );
    eyes.position.set(0, 0.135, 0.145);
    const cowlTop = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.14, 0.32),
      new THREE.MeshStandardMaterial({ color: 0x065f46, roughness: 0.68 })
    );
    cowlTop.position.set(0, 0.21, -0.01);
    const cowlBack = new THREE.Mesh(
      new THREE.BoxGeometry(0.34, 0.34, 0.18),
      new THREE.MeshStandardMaterial({ color: 0x064e3b, roughness: 0.72 })
    );
    cowlBack.position.set(0, 0.08, -0.11);
    head.add(mask, eyes, cowlTop, cowlBack);
  }

  let capeMesh: THREE.Mesh | undefined;
  const pauldronMat = new THREE.MeshStandardMaterial({
    color: 0xd97706,
    metalness: 0.85,
    roughness: 0.25,
  });
  if (shoulderL) {
    const pL = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.18, 0.24), pauldronMat);
    shoulderL.add(pL);
  }
  if (shoulderR) {
    const pR = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.18, 0.24), pauldronMat);
    shoulderR.add(pR);
  }

  if (chest) {
    capeMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.74, 1.35, 0.05),
      new THREE.MeshStandardMaterial({ color: 0x064e3b, roughness: 0.75, side: THREE.DoubleSide })
    );
    capeMesh.position.set(0, -0.45, -0.22);
    capeMesh.rotation.x = 0.18;
    chest.add(capeMesh);

    const claspL = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), pauldronMat);
    claspL.position.set(0.18, 0.18, 0.16);
    const claspR = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), pauldronMat);
    claspR.position.set(-0.18, 0.18, 0.16);
    chest.add(claspL, claspR);
  }

  const doomOrbMat = new THREE.MeshBasicMaterial({ color: 0x10b981 });
  if (handL) handL.add(new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 10), doomOrbMat));
  if (handR) handR.add(new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 10), doomOrbMat));

  group.add(modelRoot);

  // Orbiting Phase Halo Rings around Doom
  const bossOrbitalRings = new THREE.Group();
  bossOrbitalRings.position.y = 1.6;
  const ring1 = new THREE.Mesh(
    new THREE.TorusGeometry(1.05, 0.035, 8, 32),
    new THREE.MeshBasicMaterial({ color: 0x10b981, transparent: true, opacity: 0.65 })
  );
  const ring2 = new THREE.Mesh(
    new THREE.TorusGeometry(1.25, 0.028, 8, 32),
    new THREE.MeshBasicMaterial({ color: 0xa855f7, transparent: true, opacity: 0 })
  );
  ring1.rotation.x = Math.PI * 0.35;
  ring2.rotation.y = Math.PI * 0.4;
  bossOrbitalRings.add(ring1, ring2);
  group.add(bossOrbitalRings);

  const rings = attachSharedStageRings(group, '#10b981', 1.28);
  rings.shieldMesh.position.y = 1.4;
  rings.shieldMesh.scale.setScalar(1.3);

  const mixer = new THREE.AnimationMixer(modelRoot);
  const actions = makeClipActionMap(
    mixer,
    baseRig.animations,
    'Spell_Simple_Idle_Loop',
    'Spell_Simple_Shoot',
    'Sword_Attack'
  );

  const bossChar: AnimatedCharacter3D = {
    kind: 'boss',
    id: bossId,
    group,
    modelRoot,
    mixer,
    actions,
    currentState: 'idle',
    ...rings,
    bossOrbitalRings,
    ...(capeMesh ? { capeMesh } : {}),
    ...(handL ? { handLAnchor: handL } : {}),
    ...(handR ? { handRAnchor: handR } : {}),
    basePos: new THREE.Vector3(),
    baseScale: bossScale,
    baseRotY: -Math.PI * 0.45,
    update(delta: number, elapsed: number) {
      mixer.update(delta);
      bossOrbitalRings.rotation.y += delta * 0.85;
      ring1.rotation.z += delta * 0.5;
      ring2.rotation.x += delta * 0.65;
      if (capeMesh) {
        capeMesh.rotation.x = 0.18 + Math.sin(elapsed * 2.8) * 0.06;
      }
      if (rings.shieldMesh.material instanceof THREE.MeshBasicMaterial && rings.shieldMesh.material.opacity > 0.01) {
        rings.shieldMesh.rotation.y -= delta * 0.9;
      }
    },
    playAnim(nextState: CharacterAnimState, returnToIdle = true) {
      if (this.currentState === 'defeat' && nextState !== 'idle') return;
      const prevAction = actions[this.currentState];
      const nextAction = actions[nextState];
      if (!nextAction) return;
      this.currentState = nextState;
      nextAction.reset();
      nextAction.play();
      if (prevAction && prevAction !== nextAction) {
        nextAction.crossFadeFrom(prevAction, 0.14, true);
      }
      if (returnToIdle && (nextState === 'attack' || nextState === 'ultimate' || nextState === 'hit')) {
        const dur = Math.min(0.85, Math.max(0.45, nextAction.getClip().duration * 0.85));
        setTimeout(() => {
          if (this.currentState === nextState) {
            this.playAnim('idle', false);
          }
        }, dur * 1000);
      }
    },
    setBossPhaseVisuals(phase: 1 | 2 | 3) {
      const m1 = ring1.material as THREE.MeshBasicMaterial;
      const m2 = ring2.material as THREE.MeshBasicMaterial;
      const padMat = rings.positionPad.material as THREE.MeshBasicMaterial;
      if (phase === 1) {
        m1.color.setHex(0x10b981);
        m1.opacity = 0.65;
        m2.opacity = 0;
        padMat.color.setHex(0x10b981);
        doomOrbMat.color.setHex(0x10b981);
      } else if (phase === 2) {
        m1.color.setHex(0xa855f7);
        m1.opacity = 0.85;
        m2.color.setHex(0x38bdf8);
        m2.opacity = 0.72;
        padMat.color.setHex(0xa855f7);
        doomOrbMat.color.setHex(0xc084fc);
      } else {
        m1.color.setHex(0xfacc15);
        m1.opacity = 0.95;
        m2.color.setHex(0xf43f5e);
        m2.opacity = 0.92;
        padMat.color.setHex(0xf43f5e);
        doomOrbMat.color.setHex(0xfef08a);
      }
    },
  };

  group.rotation.y = bossChar.baseRotY;
  return bossChar;
}
