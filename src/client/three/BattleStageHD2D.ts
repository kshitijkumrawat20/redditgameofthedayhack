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
import { createHD2DBattlefield, type HD2DBattlefield } from './hd2dBattlefield';
import { createHD2DBoss, createHD2DHero, type HD2DCharacter } from './hd2dCharacterBuilder';
import { createContactShadowTexture } from './hd2dTextures';
import { createVfxSystem3D, type VfxSystem3D } from './vfxSystem';

// Staggered HD-2D stage slots — zero silhouette overlap on desktop & 100% framed on mobile portrait
const HERO_SLOTS_HD2D: Record<HeroPosition, THREE.Vector3> = {
  support: new THREE.Vector3(-2.78, 0.0, -0.35),
  middle: new THREE.Vector3(-1.82, 0.0, 0.65),
  frontline: new THREE.Vector3(-0.88, 0.0, -0.28),
};

const BOSS_POS_HD2D = new THREE.Vector3(1.82, 0.0, -0.08);

export class BattleStageHD2D {
  private overlayLayer: HTMLDivElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private battlefield: HD2DBattlefield;
  private vfx: VfxSystem3D;
  private shadowTex: THREE.Texture;

  private heroChars: HD2DCharacter[] = [];
  private bossChar: HD2DCharacter | null = null;
  private state: ArenaSyncPayload | null = null;
  private lastHeroKey = '';
  private lastBossId = '';
  private lastPhase: 1 | 2 | 3 = 1;
  private lastBossShield = 0;
  private syncToken = 0;

  private flashLight: THREE.PointLight;
  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();

  private rafId = 0;
  private lastTime = performance.now();
  private elapsed = 0;
  private hitStopTimer = 0;
  private shakeStrength = 0;
  private cameraDollyTimer = 0;
  private cameraDollyTarget = new THREE.Vector3(0, 1.15, 0);

  private resizeObserver: ResizeObserver | null = null;
  private stopSyncListener: (() => void) | null = null;
  private stopVfxListener: (() => void) | null = null;
  private disposed = false;

  private constructor(container: HTMLElement, renderer: THREE.WebGLRenderer) {
    this.renderer = renderer;
    const theme = getActiveTheme();

    const width = Math.max(200, container.clientWidth || window.innerWidth || 800);
    const height = Math.max(200, container.clientHeight || window.innerHeight || 600);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#040712');
    this.scene.fog = new THREE.FogExp2('#070b18', 0.022);

    const aspect = width / height;
    const isPortrait = aspect < 0.85;
    this.camera = new THREE.PerspectiveCamera(isPortrait ? 48 : 34, aspect, 0.1, 100);
    this.camera.position.set(isPortrait ? -0.15 : 0, isPortrait ? 2.15 : 1.95, isPortrait ? 10.6 : 7.8);
    this.camera.lookAt(isPortrait ? -0.15 : 0.1, isPortrait ? 0.65 : 1.05, 0);

    // Subtle atmospheric comic diorama lighting
    const hemi = new THREE.HemisphereLight(0x93c5fd, 0x0f172a, 1.25);
    this.scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xf8fafc, 1.1);
    keyLight.position.set(2, 8, 6);
    this.scene.add(keyLight);

    this.flashLight = new THREE.PointLight(0xfacc15, 0, 14, 2);
    this.flashLight.position.set(0, 2.5, 2.5);
    this.scene.add(this.flashLight);

    this.shadowTex = createContactShadowTexture();
    this.battlefield = createHD2DBattlefield(theme.arenaBackground);
    this.scene.add(this.battlefield.group);

    this.vfx = createVfxSystem3D();
    this.scene.add(this.vfx.group);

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
      void this.syncState().then(() => {
        if (prevPhase !== 'battle' && next.phase === 'battle') {
          this.playBossIntro();
        }
      });
    });
    this.stopVfxListener = onArenaVfx((payload) => this.handleVfx(payload));
  }

  public static async mount(container: HTMLElement): Promise<BattleStageHD2D> {
    const width = Math.max(200, container.clientWidth || window.innerWidth || 800);
    const height = Math.max(200, container.clientHeight || window.innerHeight || 600);

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
      alpha: false,
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    container.appendChild(renderer.domElement);

    const stage = new BattleStageHD2D(container, renderer);
    await stage.syncState();
    if (!stage.disposed) {
      stage.startLoop();
    }
    return stage;
  }

  private handleResize(width: number, height: number): void {
    const aspect = width / height;
    this.camera.fov = aspect < 0.85 ? 58 : 36;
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
          HERO_SLOTS_HD2D[hState.position].clone().setY(0.06),
          pres.primaryColor,
          1.45
        );
        emitIntelToast(
          `${pres.displayName} [${hState.position.toUpperCase()}]: ${hState.hp}/${hState.maxHp} HP · ${hState.ultCharge}% Ult${hState.rage > 0 ? ` · +${hState.rage} Rage` : ''}`
        );
      }
    } else if (obj.userData.entityType === 'boss') {
      const bossPres = getBossPresentation(this.state.bossId);
      this.vfx.spawnShockwave(BOSS_POS_HD2D.clone().setY(0.08), bossPres.accentColor, 2.0);
      emitIntelToast(
        `${bossPres.displayName} (${bossPres.phaseTitles[this.state.bossPhase - 1]}): ${this.state.bossHp}/${this.state.bossMaxHp} HP${this.state.bossShield > 0 ? ` + ${this.state.bossShield} Shield` : ''}`
      );
    }
  };

  private async syncState(): Promise<void> {
    if (!this.state || this.disposed) return;
    const token = ++this.syncToken;
    const s = this.state;

    if (!this.bossChar || this.lastBossId !== s.bossId) {
      const bossPres = getBossPresentation(s.bossId);
      const nextBoss = await createHD2DBoss(
        s.bossId,
        [bossPres.phase1Sprite, bossPres.phase2Sprite, bossPres.phase3Sprite],
        this.shadowTex
      );
      if (this.disposed || token !== this.syncToken) {
        nextBoss.dispose();
        return;
      }
      if (this.bossChar) {
        this.scene.remove(this.bossChar.group);
        this.bossChar.dispose();
      }
      this.lastBossId = s.bossId;
      this.bossChar = nextBoss;
      this.bossChar.basePos.copy(BOSS_POS_HD2D);
      this.bossChar.group.position.copy(BOSS_POS_HD2D);
      this.scene.add(this.bossChar.group);
    }

    if (this.bossChar.setBossPhase) {
      this.bossChar.setBossPhase(s.bossPhase);
    }
    if (s.bossPhase !== this.lastPhase && s.phase === 'battle') {
      this.lastPhase = s.bossPhase;
      const bossPres = getBossPresentation(s.bossId);
      const color = s.bossPhase === 2 ? '#c084fc' : '#f43f5e';
      this.vfx.spawnPillar(BOSS_POS_HD2D, color);
      this.cameraDollyTimer = 0.6;
      this.cameraDollyTarget.copy(BOSS_POS_HD2D).add(new THREE.Vector3(0, 1.4, 0));
      this.spawnFloatingPopup(
        BOSS_POS_HD2D.clone().add(new THREE.Vector3(0, 3.2, 0)),
        bossPres.phaseTitles[s.bossPhase - 1] ?? `PHASE ${s.bossPhase}`,
        color,
        true
      );
    } else {
      this.lastPhase = s.bossPhase;
    }

    if (this.lastBossShield > 0 && s.bossShield === 0 && s.phase === 'battle') {
      this.vfx.spawnBurst(BOSS_POS_HD2D.clone().add(new THREE.Vector3(0, 1.5, 0)), '#38bdf8', 32, 5.5);
      this.spawnFloatingPopup(
        BOSS_POS_HD2D.clone().add(new THREE.Vector3(0, 2.7, 0)),
        'SHIELD SHATTERED!',
        '#38bdf8'
      );
      this.shakeStrength = Math.max(this.shakeStrength, 0.16);
    }
    this.lastBossShield = s.bossShield;

    this.bossChar.alive = s.bossHp > 0;
    if (s.bossHp <= 0) {
      this.bossChar.triggerAnim('defeat');
    } else if (this.bossChar.bossAuraPlane) {
      this.bossChar.triggerAnim('idle');
    }

    (this.bossChar.shieldRing.material as THREE.MeshBasicMaterial).opacity =
      s.bossHp > 0 && s.bossShield > 0 ? 0.72 : 0;

    // Rebuild or reposition heroes cleanly
    const heroKey = s.heroes.map((h) => `${h.id}:${h.position}`).join(',');
    if (heroKey !== this.lastHeroKey) {
      const builtHeroes = await Promise.all(
        s.heroes.map((hState) => {
          const pres = getHeroPresentation(hState.id);
          return createHD2DHero(hState.id, pres.fullSpritePath, hState.position, this.shadowTex);
        })
      );
      if (this.disposed || token !== this.syncToken) {
        builtHeroes.forEach((h) => h.dispose());
        return;
      }
      this.lastHeroKey = heroKey;
      for (const old of this.heroChars) {
        this.scene.remove(old.group);
        old.dispose();
      }
      this.heroChars = builtHeroes;
      this.heroChars.forEach((char, idx) => {
        const pos = s.heroes[idx]?.position ?? 'support';
        const worldPos = HERO_SLOTS_HD2D[pos];
        char.basePos.copy(worldPos);
        char.group.position.copy(worldPos);
        this.scene.add(char.group);
      });
    }

    // Update hero living/KO/Ult/Shield/Target status
    const targetedIndices = this.computeTargetedIndices(s);
    s.heroes.forEach((hState, idx) => {
      const char = this.heroChars[idx];
      if (!char) return;
      const wasDead = !char.alive;
      char.alive = hState.alive;
      if (!hState.alive) {
        char.triggerAnim('defeat');
      } else if (wasDead && hState.alive) {
        char.triggerAnim('idle');
      }

      (char.shieldRing.material as THREE.MeshBasicMaterial).opacity =
        hState.alive && s.squadBlock > 0 ? 0.65 : 0;
      (char.ultRing.material as THREE.MeshBasicMaterial).opacity =
        hState.alive && hState.ultCharge >= 100 && s.phase === 'battle' ? 0.85 : 0;

      const targetMat = char.targetRing.material as THREE.MeshBasicMaterial;
      if (s.phase === 'battle' && hState.alive && targetedIndices.includes(idx)) {
        targetMat.color.setHex(s.intentCounterable ? 0xf59e0b : 0xef4444);
        targetMat.opacity = 0.9;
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
    const isPortrait = (this.camera.aspect || 1.6) < 0.85;
    if (!isPortrait) {
      this.cameraDollyTimer = 0.45;
      this.cameraDollyTarget.set(0.25, 1.15, 0);
    }
    this.vfx.spawnPillar(BOSS_POS_HD2D, '#10b981');
    const bossPres = getBossPresentation(this.state?.bossId ?? 'chrono_veyl');
    this.spawnFloatingPopup(
      BOSS_POS_HD2D.clone().add(new THREE.Vector3(0, 3.0, 0)),
      `${bossPres.displayName.toUpperCase()} DESCENDS!`,
      '#34d399',
      true
    );
  }

  private handleVfx(vfx: ArenaVfxPayload): void {
    if (this.disposed) return;
    const heroChar =
      (vfx.heroId ? this.heroChars.find((h) => h.id === vfx.heroId) : this.heroChars[0]) ??
      this.heroChars[0];
    const origin = heroChar
      ? heroChar.basePos.clone().add(new THREE.Vector3(0.35, 1.15, 0))
      : new THREE.Vector3(-1.5, 1.15, 0);
    const bossHit = BOSS_POS_HD2D.clone().add(new THREE.Vector3(-0.25, 1.55, 0));

    if (vfx.kind === 'ultimate') {
      const pres = getHeroPresentation(vfx.heroId ?? 'volt9');
      const color = vfx.color ?? pres.primaryColor;
      if (heroChar) heroChar.triggerAnim('ultimate');
      if (this.bossChar) this.bossChar.triggerAnim('hit');

      this.vfx.spawnPillar(BOSS_POS_HD2D, color);
      this.vfx.spawnBeam(origin, bossHit, color, 0.2);
      this.flashLight.color.set(color);
      this.flashLight.intensity = 5.0;
      this.shakeStrength = 0.24;
      this.hitStopTimer = 0.05;
      this.cameraDollyTimer = 0.65;
      if (heroChar) {
        this.cameraDollyTarget.copy(heroChar.basePos).lerp(BOSS_POS_HD2D, 0.4).add(new THREE.Vector3(0, 1.1, 0));
      }
      this.spawnFloatingPopup(new THREE.Vector3(0.3, 2.75, 0), vfx.label ?? 'ULTIMATE!', color, true);
    } else if (vfx.kind === 'attack' || vfx.kind === 'counter') {
      const heroId = vfx.heroId ?? 'volt9';
      const pres = getHeroPresentation(heroId);
      if (heroChar) heroChar.triggerAnim('attack');
      if (this.bossChar) this.bossChar.triggerAnim('hit');

      if (pres.vfxStyle === 'repulsor_beam') {
        this.vfx.spawnBeam(origin.clone().add(new THREE.Vector3(0, 0.65, 0)), bossHit, '#38bdf8', 0.13);
        this.vfx.spawnBeam(origin.clone().add(new THREE.Vector3(0, 0.45, 0.15)), bossHit, '#ef4444', 0.08);
      } else if (pres.vfxStyle === 'sky_lightning') {
        this.vfx.spawnLightning(bossHit, '#38bdf8');
      } else if (pres.vfxStyle === 'ground_smash') {
        this.vfx.spawnShockwave(BOSS_POS_HD2D.clone().setY(0.08), '#22c55e', 3.4);
        this.vfx.spawnBurst(bossHit, '#4ade80', 30, 5.5);
      } else if (pres.vfxStyle === 'eldritch_portal') {
        this.vfx.spawnPortalRing(origin.clone().add(new THREE.Vector3(0.4, 0.4, 0)), '#f59e0b');
        this.vfx.spawnPortalRing(bossHit, '#fbbf24');
        this.vfx.spawnBeam(origin, bossHit, '#fbbf24', 0.11);
      } else if (pres.vfxStyle === 'shield_throw') {
        this.vfx.spawnShieldBoomerang(origin, bossHit);
      } else {
        this.vfx.spawnChaosOrb(origin, bossHit, '#f43f5e');
        this.vfx.spawnShockwave(BOSS_POS_HD2D.clone().setY(0.1), '#f43f5e', 2.4);
      }

      this.flashLight.color.set(pres.primaryColor);
      this.flashLight.intensity = 3.0;
      this.shakeStrength = vfx.kind === 'counter' ? 0.18 : 0.1;
      this.hitStopTimer = 0.035;
      this.spawnFloatingPopup(
        bossHit.clone().add(new THREE.Vector3(0, 1.15, 0)),
        vfx.label ?? (vfx.kind === 'counter' ? 'COUNTER!' : 'HIT!'),
        vfx.kind === 'counter' ? '#facc15' : '#ffffff'
      );
    } else if (vfx.kind === 'synergy') {
      const color = vfx.color ?? '#facc15';
      this.heroChars.forEach((hc) => hc.triggerAnim('attack'));
      if (this.bossChar) this.bossChar.triggerAnim('hit');
      this.vfx.spawnBeam(origin, bossHit, color, 0.18);
      this.vfx.spawnPortalRing(bossHit, color);
      this.vfx.spawnBurst(bossHit, color, 32, 6);
      this.flashLight.color.set(color);
      this.flashLight.intensity = 4.0;
      this.shakeStrength = 0.18;
      this.spawnFloatingPopup(new THREE.Vector3(0.25, 2.55, 0), vfx.label ?? 'TEAM-UP!', color, true);
    } else if (vfx.kind === 'block') {
      this.heroChars.forEach((hc) => this.vfx.spawnShockwave(hc.basePos.clone().setY(0.08), '#38bdf8', 1.45));
      this.spawnFloatingPopup(origin.clone().add(new THREE.Vector3(0, 1.0, 0)), vfx.label ?? 'SHIELD+', '#38bdf8');
    } else if (vfx.kind === 'heal') {
      this.heroChars.forEach((hc) => this.vfx.spawnBurst(hc.basePos.clone().setY(1.0), '#34d399', 16, 3));
      this.spawnFloatingPopup(origin.clone().add(new THREE.Vector3(0, 1.0, 0)), vfx.label ?? 'HEAL+', '#34d399');
    } else if (vfx.kind === 'reposition') {
      this.heroChars.forEach((hc) => this.vfx.spawnShockwave(hc.basePos.clone().setY(0.06), '#22d3ee', 1.25));
      this.spawnFloatingPopup(new THREE.Vector3(-1.8, 2.1, 0), vfx.label ?? 'SWAP!', '#22d3ee');
    } else if (vfx.kind === 'boss_attack') {
      if (this.bossChar) this.bossChar.triggerAnim('attack');
      const targetHero = this.heroChars[0];
      const hitWorld = targetHero
        ? targetHero.basePos.clone().add(new THREE.Vector3(0, 1.15, 0))
        : new THREE.Vector3(-1.5, 1.15, 0);
      this.vfx.spawnBeam(bossHit, hitWorld, '#10b981', 0.16);
      this.vfx.spawnShockwave(hitWorld.clone().setY(0.1), '#f43f5e', 2.8);
      this.heroChars.forEach((hc, idx) => {
        if (this.state?.heroes[idx]?.alive) hc.triggerAnim('hit');
      });
      this.flashLight.color.set('#ef4444');
      this.flashLight.intensity = 3.5;
      this.shakeStrength = 0.2;
      this.spawnFloatingPopup(hitWorld.clone().add(new THREE.Vector3(0, 1.1, 0)), vfx.label ?? 'DOOM STRIKE!', '#fb7185');
    } else if (vfx.kind === 'victory') {
      this.heroChars.forEach((hc, idx) => {
        if (this.state?.heroes[idx]?.alive) hc.triggerAnim('victory');
      });
      this.vfx.spawnPillar(new THREE.Vector3(0, 0, 0), '#22d3ee');
      this.cameraDollyTimer = 0.8;
      this.cameraDollyTarget.set(-0.9, 1.15, 0);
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

      for (const hc of this.heroChars) {
        hc.update(rawDelta, this.elapsed, this.camera);
      }
      if (this.bossChar) {
        this.bossChar.update(rawDelta, this.elapsed, this.camera);
      }

      if (this.flashLight.intensity > 0.01) {
        this.flashLight.intensity = Math.max(0, this.flashLight.intensity - rawDelta * 14);
      }

      // Dynamic 3/4 HD-2D camera composition
      const aspect = this.camera.aspect || 1.6;
      const isPortrait = aspect < 0.85;
      const baseZ = isPortrait ? 15.2 : 8.9;
      const baseX = (isPortrait ? -0.38 : -0.15) + Math.sin(this.elapsed * 0.35) * 0.14;
      const baseY = (isPortrait ? 2.75 : 2.15) + Math.cos(this.elapsed * 0.28) * 0.08;

      let camX = baseX;
      let camY = baseY;
      let camZ = baseZ;
      let lookTarget = new THREE.Vector3(isPortrait ? -0.38 : -0.1, isPortrait ? 0.52 : 1.15, 0);

      if (this.cameraDollyTimer > 0) {
        this.cameraDollyTimer = Math.max(0, this.cameraDollyTimer - rawDelta);
        const w = Math.sin(Math.min(1, this.cameraDollyTimer / 0.65) * Math.PI);
        camZ = THREE.MathUtils.lerp(baseZ, baseZ - 1.65, w);
        camY = THREE.MathUtils.lerp(baseY, baseY - 0.25, w);
        lookTarget = lookTarget.lerp(this.cameraDollyTarget, w * 0.55);
      }

      if (this.shakeStrength > 0.003) {
        camX += (Math.random() - 0.5) * this.shakeStrength;
        camY += (Math.random() - 0.5) * this.shakeStrength;
        this.shakeStrength = Math.max(0, this.shakeStrength - rawDelta * 1.3);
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

    this.heroChars.forEach((h) => h.dispose());
    this.bossChar?.dispose();
    this.battlefield.dispose();
    this.vfx.dispose();
    this.shadowTex.dispose();
    this.overlayLayer.remove();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
