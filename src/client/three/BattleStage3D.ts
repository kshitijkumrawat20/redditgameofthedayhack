import * as THREE from 'three';
import type { HeroPosition } from '../../shared/incursion/types';
import {
  emitIntelToast,
  getLatestArenaState,
  onArenaSync,
  onArenaVfx,
  type ArenaSyncPayload,
  type ArenaVfxPayload,
} from '../eventBus';
import { getActiveTheme, getBossPresentation, getHeroPresentation } from '../theme/rosterTheme';
import { loadHeroBaseRig, type LoadedHeroRig } from './assetLoader';
import { createBattlefield3D, type Battlefield3D } from './battlefieldBuilder';
import {
  createDoomBossCharacter3D,
  createHeroCharacter3D,
  type AnimatedCharacter3D,
} from './characterBuilder';
import { createVfxSystem3D, type VfxSystem3D } from './vfxSystem';

const HERO_SLOT_WORLD: Record<HeroPosition, THREE.Vector3> = {
  support: new THREE.Vector3(-3.15, 0.08, -1.05),
  middle: new THREE.Vector3(-2.15, 0.08, 0.72),
  frontline: new THREE.Vector3(-1.1, 0.08, -0.25),
};

const BOSS_WORLD = new THREE.Vector3(2.55, 0.28, 0.0);

export class BattleStage3D {
  private overlayLayer: HTMLDivElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private battlefield: Battlefield3D;
  private vfx: VfxSystem3D;
  private baseRig: LoadedHeroRig | null = null;

  private heroChars: AnimatedCharacter3D[] = [];
  private bossChar: AnimatedCharacter3D | null = null;
  private state: ArenaSyncPayload | null = null;
  private lastHeroKey = '';
  private lastBossId = '';
  private lastPhase: 1 | 2 | 3 = 1;
  private lastBossShield = 0;

  private flashLight: THREE.PointLight;
  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();

  private rafId = 0;
  private lastTime = performance.now();
  private elapsed = 0;
  private hitStopTimer = 0;
  private shakeStrength = 0;
  private cameraDollyTimer = 0;
  private cameraDollyTarget = new THREE.Vector3(0, 1.4, 0);
  private heroLungeTimers = new Map<string, { timer: number; targetX: number }>();
  private bossLungeTimer = 0;

  private resizeObserver: ResizeObserver | null = null;
  private stopSyncListener: (() => void) | null = null;
  private stopVfxListener: (() => void) | null = null;
  private disposed = false;

  private constructor(
    container: HTMLElement,
    renderer: THREE.WebGLRenderer
  ) {
    this.renderer = renderer;
    const theme = getActiveTheme();

    const width = Math.max(200, container.clientWidth || window.innerWidth || 800);
    const height = Math.max(200, container.clientHeight || window.innerHeight || 600);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#040712');
    this.scene.fog = new THREE.FogExp2('#070d1f', 0.024);

    // Responsive FOV adjusts subtly for narrow mobile portrait viewports so all 3 heroes & Doom frame cleanly
    const aspect = width / height;
    const fov = aspect < 0.8 ? 56 : 44;
    this.camera = new THREE.PerspectiveCamera(fov, aspect, 0.1, 100);
    this.camera.position.set(0, 4.3, aspect < 0.8 ? 13.6 : 11.2);
    this.camera.lookAt(0, 1.35, 0);

    // Optimized mobile 3-point lighting (no expensive shadow maps)
    const hemi = new THREE.HemisphereLight(0x7dd3fc, 0x1e1b4b, 1.05);
    this.scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xf8fafc, 1.45);
    keyLight.position.set(3, 10, 8);
    this.scene.add(keyLight);

    const portalRim = new THREE.DirectionalLight(0x22d3ee, 1.15);
    portalRim.position.set(0, 6, -12);
    this.scene.add(portalRim);

    this.flashLight = new THREE.PointLight(0xfacc15, 0, 16, 2);
    this.flashLight.position.set(0, 2.8, 2);
    this.scene.add(this.flashLight);

    this.battlefield = createBattlefield3D(theme.arenaBackground);
    this.scene.add(this.battlefield.group);

    this.vfx = createVfxSystem3D();
    this.scene.add(this.vfx.group);

    // Floating HTML popup overlay layer for crisp damage numbers
    this.overlayLayer = document.createElement('div');
    this.overlayLayer.style.position = 'absolute';
    this.overlayLayer.style.inset = '0';
    this.overlayLayer.style.pointerEvents = 'none';
    this.overlayLayer.style.overflow = 'hidden';
    this.overlayLayer.style.zIndex = '4';
    container.appendChild(this.overlayLayer);

    this.handleResize(width, height);
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver((entries) => {
        for (const entry of entries) {
          const w = Math.floor(entry.contentRect.width);
          const h = Math.floor(entry.contentRect.height);
          if (w > 0 && h > 0) this.handleResize(w, h);
        }
      });
      this.resizeObserver.observe(container);
    }

    this.renderer.domElement.addEventListener('pointerdown', this.handlePointerDown);

    this.state = getLatestArenaState();
    this.stopSyncListener = onArenaSync((next) => {
      const prevPhase = this.state?.phase;
      this.state = next;
      this.syncState();
      if (prevPhase !== 'battle' && next.phase === 'battle') {
        this.playBossIntro();
      }
    });
    this.stopVfxListener = onArenaVfx((payload) => this.handleVfx(payload));
  }

  public static async mount(container: HTMLElement): Promise<BattleStage3D> {
    const width = Math.max(200, container.clientWidth || window.innerWidth || 800);
    const height = Math.max(200, container.clientHeight || window.innerHeight || 600);

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
      alpha: false,
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    container.appendChild(renderer.domElement);

    const stage = new BattleStage3D(container, renderer);
    stage.baseRig = await loadHeroBaseRig();
    if (stage.disposed) return stage;

    stage.syncState();
    stage.startLoop();
    return stage;
  }

  private handleResize(width: number, height: number): void {
    const aspect = width / height;
    this.camera.fov = aspect < 0.8 ? 60 : 44;
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  }

  private handlePointerDown = (event: PointerEvent): void => {
    if (!this.state) return;
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    this.pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointer, this.camera);

    const targets: THREE.Object3D[] = this.heroChars.map((h) => h.group);
    if (this.bossChar) targets.push(this.bossChar.group);

    const hits = this.raycaster.intersectObjects(targets, true);
    if (hits.length === 0) return;

    let obj: THREE.Object3D | null = hits[0]!.object;
    while (obj && !obj.userData?.entityType) {
      obj = obj.parent;
    }
    if (!obj) return;

    if (obj.userData.entityType === 'hero' && typeof obj.userData.heroId === 'string') {
      const hState = this.state.heroes.find((h) => h.id === obj!.userData.heroId);
      if (hState) {
        const pres = getHeroPresentation(hState.id);
        this.vfx.spawnShockwave(
          HERO_SLOT_WORLD[hState.position].clone().setY(0.12),
          pres.primaryColor,
          1.7
        );
        emitIntelToast(
          `${pres.displayName} [${hState.position.toUpperCase()}]: ${hState.hp}/${hState.maxHp} HP · ${hState.ultCharge}% Ult${hState.rage > 0 ? ` · +${hState.rage} Rage` : ''}`
        );
      }
    } else if (obj.userData.entityType === 'boss') {
      const bossPres = getBossPresentation(this.state.bossId);
      this.vfx.spawnShockwave(BOSS_WORLD.clone().setY(0.15), bossPres.accentColor, 2.2);
      emitIntelToast(
        `${bossPres.displayName} (${bossPres.phaseTitles[this.state.bossPhase - 1]}): ${this.state.bossHp}/${this.state.bossMaxHp} HP${this.state.bossShield > 0 ? ` + ${this.state.bossShield} Shield` : ''}`
      );
    }
  };

  private syncState(): void {
    if (!this.baseRig || !this.state || this.disposed) return;

    // Ensure Boss instance matches bossId
    if (!this.bossChar || this.lastBossId !== this.state.bossId) {
      if (this.bossChar) {
        this.scene.remove(this.bossChar.group);
      }
      this.lastBossId = this.state.bossId;
      this.bossChar = createDoomBossCharacter3D(this.state.bossId, this.baseRig);
      this.bossChar.basePos.copy(BOSS_WORLD);
      this.bossChar.group.position.copy(BOSS_WORLD);
      this.scene.add(this.bossChar.group);
    }

    // Phase visuals & transition burst
    if (this.bossChar.setBossPhaseVisuals) {
      this.bossChar.setBossPhaseVisuals(this.state.bossPhase);
    }
    if (this.state.bossPhase !== this.lastPhase && this.state.phase === 'battle') {
      this.lastPhase = this.state.bossPhase;
      const bossPres = getBossPresentation(this.state.bossId);
      const color = this.state.bossPhase === 2 ? '#c084fc' : '#f43f5e';
      this.vfx.spawnPillar(BOSS_WORLD, color);
      this.spawnFloatingPopup(
        BOSS_WORLD.clone().add(new THREE.Vector3(0, 3.3, 0)),
        bossPres.phaseTitles[this.state.bossPhase - 1] ?? `PHASE ${this.state.bossPhase}`,
        color
      );
    } else {
      this.lastPhase = this.state.bossPhase;
    }

    // Shield shatter feedback
    if (this.lastBossShield > 0 && this.state.bossShield === 0 && this.state.phase === 'battle') {
      this.vfx.spawnBurst(BOSS_WORLD.clone().add(new THREE.Vector3(0, 1.5, 0)), '#38bdf8', 32, 6);
      this.spawnFloatingPopup(
        BOSS_WORLD.clone().add(new THREE.Vector3(0, 2.7, 0)),
        'SHIELD SHATTERED!',
        '#38bdf8'
      );
      this.shakeStrength = Math.max(this.shakeStrength, 0.22);
    }
    this.lastBossShield = this.state.bossShield;

    const bossShieldMat = this.bossChar.shieldMesh.material as THREE.MeshBasicMaterial;
    bossShieldMat.opacity = this.state.bossShield > 0 ? 0.16 : 0;

    if (this.state.bossHp <= 0 && this.bossChar.currentState !== 'defeat') {
      this.bossChar.playAnim('defeat', false);
    } else if (this.state.bossHp > 0 && this.bossChar.currentState === 'defeat') {
      this.bossChar.playAnim('idle', false);
    }

    // Rebuild or reposition heroes cleanly
    const heroKey = this.state.heroes.map((h) => `${h.id}:${h.position}`).join(',');
    if (heroKey !== this.lastHeroKey) {
      this.lastHeroKey = heroKey;
      for (const old of this.heroChars) {
        this.scene.remove(old.group);
      }
      this.heroChars = this.state.heroes.map((hState) => {
        const pres = getHeroPresentation(hState.id);
        const char = createHeroCharacter3D(hState.id, this.baseRig!, hState.position, pres.primaryColor);
        const worldPos = HERO_SLOT_WORLD[hState.position];
        char.basePos.copy(worldPos);
        char.group.position.copy(worldPos);
        this.scene.add(char.group);
        return char;
      });
    }

    // Sync living, KO, Ult Ready, Shield, and Boss Target Reticles
    const targetedIndices = this.computeTargetedIndices(this.state);
    this.state.heroes.forEach((hState, idx) => {
      const char = this.heroChars[idx];
      if (!char) return;
      if (!hState.alive && char.currentState !== 'defeat') {
        char.playAnim('defeat', false);
      } else if (hState.alive && (char.currentState === 'defeat' || char.currentState === 'victory')) {
        char.playAnim('idle', false);
      }
      const shieldMat = char.shieldMesh.material as THREE.MeshBasicMaterial;
      shieldMat.opacity = hState.alive && (this.state?.squadBlock ?? 0) > 0 ? 0.14 : 0;

      const ultMat = char.ultAura.material as THREE.MeshBasicMaterial;
      ultMat.opacity = hState.alive && hState.ultCharge >= 100 && this.state?.phase === 'battle' ? 0.9 : 0;

      const targetMat = char.targetRing.material as THREE.MeshBasicMaterial;
      if (this.state?.phase === 'battle' && hState.alive && targetedIndices.includes(idx)) {
        targetMat.color.setHex(this.state.intentCounterable ? 0xf59e0b : 0xef4444);
        targetMat.opacity = 0.85;
      } else {
        targetMat.opacity = 0;
      }
    });
  }

  private computeTargetedIndices(s: ArenaSyncPayload): number[] {
    if (s.intentDamage <= 0) return [];
    const living = s.heroes.map((h, i) => (h.alive ? i : -1)).filter((i) => i >= 0);
    if (living.length === 0) return [];
    if (s.intentTarget === 'all_heroes') return living;
    if (s.intentTarget === 'front_and_mid') {
      const fm = [0, 1].filter((i) => s.heroes[i]?.alive);
      return fm.length > 0 ? fm : [living[0]!];
    }
    if (s.tauntHeroId) {
      const ti = s.heroes.findIndex((h) => h.id === s.tauntHeroId && h.alive);
      if (ti >= 0) return [ti];
    }
    if (s.intentTarget === 'lowest_hp') {
      return [
        living.reduce((b, c) => ((s.heroes[c]?.hp ?? 999) < (s.heroes[b]?.hp ?? 999) ? c : b), living[0]!),
      ];
    }
    if (s.intentTarget === 'highest_hp') {
      return [
        living.reduce((b, c) => ((s.heroes[c]?.hp ?? 0) > (s.heroes[b]?.hp ?? 0) ? c : b), living[0]!),
      ];
    }
    if (s.intentTarget === 'support') {
      return [s.heroes[2]?.alive ? 2 : living[living.length - 1]!];
    }
    return [living[0]!];
  }

  private playBossIntro(): void {
    if (!this.bossChar) return;
    this.cameraDollyTimer = 0.5;
    this.cameraDollyTarget.set(0.3, 1.2, 0);
    this.vfx.spawnPillar(BOSS_WORLD, '#10b981');
    const bossPres = getBossPresentation(this.state?.bossId ?? 'chrono_veyl');
    this.spawnFloatingPopup(
      BOSS_WORLD.clone().add(new THREE.Vector3(0, 3.0, 0)),
      `${bossPres.displayName.toUpperCase()} DESCENDS!`,
      '#34d399'
    );
  }

  private handleVfx(vfx: ArenaVfxPayload): void {
    if (this.disposed) return;
    const heroChar =
      (vfx.heroId ? this.heroChars.find((h) => h.id === vfx.heroId) : this.heroChars[0]) ??
      this.heroChars[0];
    const origin = heroChar ? heroChar.basePos.clone().add(new THREE.Vector3(0.4, 1.25, 0)) : new THREE.Vector3(-2, 1.3, 0);
    const bossHitPos = BOSS_WORLD.clone().add(new THREE.Vector3(-0.35, 1.55, 0));

    if (vfx.kind === 'ultimate') {
      const pres = getHeroPresentation(vfx.heroId ?? 'volt9');
      const color = vfx.color ?? pres.primaryColor;
      if (heroChar) {
        heroChar.playAnim('ultimate');
        this.heroLungeTimers.set(heroChar.id, { timer: 0.45, targetX: heroChar.basePos.x + 1.8 });
      }
      if (this.bossChar) {
        this.bossChar.playAnim('hit');
      }
      this.vfx.spawnPillar(BOSS_WORLD, color);
      this.vfx.spawnBeam(origin, bossHitPos, color, 0.24);
      this.flashLight.color.set(color);
      this.flashLight.intensity = 5.5;
      this.shakeStrength = 0.32;
      this.hitStopTimer = 0.055;
      this.cameraDollyTimer = 0.65;
      this.cameraDollyTarget.set(0.8, 1.8, 0);

      this.spawnFloatingPopup(
        new THREE.Vector3(0.5, 3.1, 0),
        vfx.label ?? 'ULTIMATE!',
        color,
        true
      );
    } else if (vfx.kind === 'attack' || vfx.kind === 'counter') {
      const heroId = vfx.heroId ?? 'volt9';
      const pres = getHeroPresentation(heroId);
      if (heroChar) {
        heroChar.playAnim('attack');
        this.heroLungeTimers.set(heroChar.id, { timer: 0.34, targetX: heroChar.basePos.x + 1.25 });
      }
      if (this.bossChar) {
        this.bossChar.playAnim('hit');
      }

      if (pres.vfxStyle === 'repulsor_beam') {
        this.vfx.spawnBeam(origin, bossHitPos, '#38bdf8', 0.14);
        this.vfx.spawnBeam(origin.clone().add(new THREE.Vector3(0, 0.2, 0.25)), bossHitPos, '#ef4444', 0.09);
      } else if (pres.vfxStyle === 'sky_lightning') {
        this.vfx.spawnLightning(bossHitPos, '#38bdf8');
      } else if (pres.vfxStyle === 'ground_smash') {
        this.vfx.spawnShockwave(new THREE.Vector3(bossHitPos.x, 0.14, bossHitPos.z), '#22c55e', 4.0);
        this.vfx.spawnBurst(bossHitPos, '#4ade80', 32, 6.2);
      } else if (pres.vfxStyle === 'eldritch_portal') {
        this.vfx.spawnPortalRing(bossHitPos, '#f59e0b');
        this.vfx.spawnBeam(origin, bossHitPos, '#fbbf24', 0.12);
      } else if (pres.vfxStyle === 'shield_throw') {
        this.vfx.spawnShieldBoomerang(origin, bossHitPos);
      } else {
        this.vfx.spawnChaosOrb(origin, bossHitPos, '#f43f5e');
        this.vfx.spawnShockwave(new THREE.Vector3(bossHitPos.x, 0.16, bossHitPos.z), '#f43f5e', 2.8);
      }

      this.flashLight.color.set(pres.primaryColor);
      this.flashLight.intensity = 3.2;
      this.shakeStrength = vfx.kind === 'counter' ? 0.24 : 0.14;
      this.hitStopTimer = 0.04;

      this.spawnFloatingPopup(
        bossHitPos.clone().add(new THREE.Vector3(0, 1.3, 0)),
        vfx.label ?? (vfx.kind === 'counter' ? 'COUNTER!' : 'HIT!'),
        vfx.kind === 'counter' ? '#facc15' : '#ffffff'
      );
    } else if (vfx.kind === 'synergy') {
      const color = vfx.color ?? '#facc15';
      this.heroChars.forEach((hc) => hc.playAnim('attack'));
      if (this.bossChar) this.bossChar.playAnim('hit');
      this.vfx.spawnBeam(origin, bossHitPos, color, 0.2);
      this.vfx.spawnPortalRing(bossHitPos, color);
      this.vfx.spawnBurst(bossHitPos, color, 34, 6.5);
      this.flashLight.color.set(color);
      this.flashLight.intensity = 4.2;
      this.shakeStrength = 0.25;
      this.spawnFloatingPopup(
        new THREE.Vector3(0.4, 2.8, 0),
        vfx.label ?? 'TEAM-UP!',
        color,
        true
      );
    } else if (vfx.kind === 'block') {
      this.heroChars.forEach((hc) => {
        this.vfx.spawnShockwave(hc.basePos.clone().setY(0.14), '#38bdf8', 1.8);
      });
      this.spawnFloatingPopup(origin.clone().add(new THREE.Vector3(0, 1.1, 0)), vfx.label ?? 'SHIELD+', '#38bdf8');
    } else if (vfx.kind === 'heal') {
      this.heroChars.forEach((hc) => {
        this.vfx.spawnBurst(hc.basePos.clone().setY(1.0), '#34d399', 16, 3.2);
      });
      this.spawnFloatingPopup(origin.clone().add(new THREE.Vector3(0, 1.1, 0)), vfx.label ?? 'HEAL+', '#34d399');
    } else if (vfx.kind === 'reposition') {
      this.heroChars.forEach((hc) => {
        this.vfx.spawnShockwave(hc.basePos.clone().setY(0.12), '#22d3ee', 1.5);
      });
      this.spawnFloatingPopup(new THREE.Vector3(-3, 2.2, 0), vfx.label ?? 'SWAP!', '#22d3ee');
    } else if (vfx.kind === 'boss_attack') {
      if (this.bossChar) {
        this.bossChar.playAnim('attack');
        this.bossLungeTimer = 0.42;
      }
      const targetHero = this.heroChars[0];
      const hitWorld = targetHero
        ? targetHero.basePos.clone().add(new THREE.Vector3(0, 1.25, 0))
        : new THREE.Vector3(-2.5, 1.25, 0);
      this.vfx.spawnBeam(bossHitPos, hitWorld, '#10b981', 0.18);
      this.vfx.spawnShockwave(hitWorld.clone().setY(0.15), '#f43f5e', 3.4);
      this.heroChars.forEach((hc, idx) => {
        if (this.state?.heroes[idx]?.alive) hc.playAnim('hit');
      });
      this.flashLight.color.set('#ef4444');
      this.flashLight.intensity = 3.8;
      this.shakeStrength = 0.25;
      this.spawnFloatingPopup(
        hitWorld.clone().add(new THREE.Vector3(0, 1.2, 0)),
        vfx.label ?? 'DOOM STRIKE!',
        '#fb7185'
      );
    } else if (vfx.kind === 'victory') {
      this.heroChars.forEach((hc, idx) => {
        if (this.state?.heroes[idx]?.alive) hc.playAnim('victory', false);
      });
      this.vfx.spawnPillar(new THREE.Vector3(0, 0, 0), '#22d3ee');
      this.cameraDollyTimer = 0.9;
      this.cameraDollyTarget.set(-1.5, 1.6, 0);
    }
  }

  private spawnFloatingPopup(
    worldPos: THREE.Vector3,
    text: string,
    color: string,
    large = false
  ): void {
    const projected = worldPos.clone().project(this.camera);
    const width = this.overlayLayer.clientWidth || 800;
    const height = this.overlayLayer.clientHeight || 600;
    const x = (projected.x * 0.5 + 0.5) * width;
    const y = (-projected.y * 0.5 + 0.5) * height;

    const el = document.createElement('div');
    el.textContent = text;
    el.style.position = 'absolute';
    el.style.left = `${Math.max(40, Math.min(width - 40, x))}px`;
    el.style.top = `${Math.max(50, Math.min(height - 90, y))}px`;
    el.style.transform = 'translate(-50%, -50%) scale(0.9)';
    el.style.fontFamily = 'var(--font-display, Impact, sans-serif)';
    el.style.fontSize = large ? '28px' : '21px';
    el.style.fontWeight = '900';
    el.style.letterSpacing = '0.05em';
    el.style.color = color;
    el.style.textShadow = '0 3px 0 #020617, 0 0 12px rgba(0,0,0,0.9)';
    el.style.whiteSpace = 'nowrap';
    el.style.pointerEvents = 'none';
    el.style.transition = 'transform 0.65s cubic-bezier(0.2, 0.8, 0.2, 1), opacity 0.65s ease';
    this.overlayLayer.appendChild(el);

    requestAnimationFrame(() => {
      el.style.transform = 'translate(-50%, -140%) scale(1.15)';
      el.style.opacity = '0';
    });
    setTimeout(() => el.remove(), 680);
  }

  private startLoop(): void {
    const tick = (now: number): void => {
      if (this.disposed) return;
      this.rafId = requestAnimationFrame(tick);

      const rawDelta = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
      this.lastTime = now;

      if (this.hitStopTimer > 0) {
        this.hitStopTimer = Math.max(0, this.hitStopTimer - rawDelta);
        this.renderer.render(this.scene, this.camera);
        return;
      }

      this.elapsed += rawDelta;
      const stability = this.state?.stabilityPercent ?? 100;
      const activeRift = this.state?.activeRift ?? 'chrono_acceleration';

      this.battlefield.update(rawDelta, this.elapsed, stability, activeRift);
      this.vfx.update(rawDelta);

      // Update Hero animations + lunges
      for (const hc of this.heroChars) {
        hc.update(rawDelta, this.elapsed);
        const lunge = this.heroLungeTimers.get(hc.id);
        if (lunge) {
          lunge.timer -= rawDelta;
          if (lunge.timer <= 0) {
            this.heroLungeTimers.delete(hc.id);
            hc.group.position.copy(hc.basePos);
          } else {
            const p = Math.sin((lunge.timer / 0.34) * Math.PI);
            hc.group.position.x = THREE.MathUtils.lerp(hc.basePos.x, lunge.targetX, Math.max(0, p));
          }
        }
      }

      // Update Doctor Doom animation + lunge
      if (this.bossChar) {
        this.bossChar.update(rawDelta, this.elapsed);
        if (this.bossLungeTimer > 0) {
          this.bossLungeTimer = Math.max(0, this.bossLungeTimer - rawDelta);
          const p = Math.sin((this.bossLungeTimer / 0.42) * Math.PI);
          this.bossChar.group.position.x = THREE.MathUtils.lerp(
            this.bossChar.basePos.x,
            this.bossChar.basePos.x - 1.35,
            Math.max(0, p)
          );
        } else {
          this.bossChar.group.position.copy(this.bossChar.basePos);
        }
      }

      // Dynamic flash light decay
      if (this.flashLight.intensity > 0.01) {
        this.flashLight.intensity = Math.max(0, this.flashLight.intensity - rawDelta * 14);
      }

      // Dynamic 3D camera gentle motion + Ultimate dolly + shake
      const aspect = this.camera.aspect || 1.6;
      const isPortrait = aspect < 0.8;
      const baseZ = isPortrait ? 14.8 : 10.6;
      const baseX = (isPortrait ? -0.22 : -0.1) + Math.sin(this.elapsed * 0.38) * 0.35;
      const baseY = (isPortrait ? 4.8 : 3.9) + Math.cos(this.elapsed * 0.28) * 0.14;

      let camX = baseX;
      let camY = baseY;
      let camZ = baseZ;
      let lookTarget = new THREE.Vector3(isPortrait ? -0.22 : -0.1, isPortrait ? 0.55 : 0.9, 0);

      if (this.cameraDollyTimer > 0) {
        this.cameraDollyTimer = Math.max(0, this.cameraDollyTimer - rawDelta);
        const w = Math.sin(Math.min(1, this.cameraDollyTimer / 0.65) * Math.PI);
        camZ = THREE.MathUtils.lerp(baseZ, baseZ - 1.8, w);
        camY = THREE.MathUtils.lerp(baseY, baseY - 0.7, w);
        lookTarget = lookTarget.lerp(this.cameraDollyTarget, w * 0.45);
      }

      if (this.shakeStrength > 0.004) {
        camX += (Math.random() - 0.5) * this.shakeStrength;
        camY += (Math.random() - 0.5) * this.shakeStrength;
        this.shakeStrength = Math.max(0, this.shakeStrength - rawDelta * 1.4);
      }

      this.camera.position.set(camX, camY, camZ);
      this.camera.lookAt(lookTarget);

      this.renderer.render(this.scene, this.camera);
    };

    this.rafId = requestAnimationFrame(tick);
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    if (this.rafId) cancelAnimationFrame(this.rafId);
    if (this.resizeObserver) this.resizeObserver.disconnect();
    if (this.stopSyncListener) this.stopSyncListener();
    if (this.stopVfxListener) this.stopVfxListener();
    this.renderer.domElement.removeEventListener('pointerdown', this.handlePointerDown);

    this.battlefield.dispose();
    this.vfx.dispose();
    this.overlayLayer.remove();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
