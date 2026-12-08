import * as Phaser from 'phaser';
import { HERO_IDS, RIFT_MODIFIERS } from '../../shared/incursion/catalog';
import type { HeroId, HeroPosition, RiftModifierId } from '../../shared/incursion/types';
import {
  getLatestArenaState,
  onArenaSync,
  onArenaVfx,
  type ArenaSyncPayload,
  type ArenaVfxPayload,
} from '../eventBus';
import { getActiveTheme, getBossPresentation, getHeroPresentation } from '../theme/rosterTheme';

type FloatingDebris = {
  rect: Phaser.GameObjects.Rectangle;
  baseX: number;
  baseY: number;
  speed: number;
  phase: number;
};

type HeroSlot = {
  id: HeroId;
  position: HeroPosition;
  container: Phaser.GameObjects.Container;
  sprite: Phaser.GameObjects.Image;
  shadow: Phaser.GameObjects.Ellipse;
  targetAura: Phaser.GameObjects.Ellipse;
  ultHalo: Phaser.GameObjects.Arc;
  posBadge: Phaser.GameObjects.Text;
  shieldDome: Phaser.GameObjects.Image;
  baseX: number;
  baseY: number;
};

function hexToNumber(hex: string): number {
  return parseInt(hex.replace('#', ''), 16);
}

const POSITION_LABELS: Record<HeroPosition, { text: string; color: string }> = {
  frontline: { text: 'FRONT', color: '#38bdf8' },
  middle: { text: 'MID', color: '#f59e0b' },
  support: { text: 'SUP', color: '#a855f7' },
};

export class BattleArenaScene extends Phaser.Scene {
  private bgImage!: Phaser.GameObjects.Image;
  private atmosphereOverlay!: Phaser.GameObjects.Rectangle;
  private skyGlow!: Phaser.GameObjects.Arc;
  private vfxGraphics!: Phaser.GameObjects.Graphics;
  private telegraphGraphics!: Phaser.GameObjects.Graphics;

  private bossContainer!: Phaser.GameObjects.Container;
  private bossSprite!: Phaser.GameObjects.Image;
  private bossShadow!: Phaser.GameObjects.Ellipse;
  private bossShieldImage!: Phaser.GameObjects.Image;
  private bossAura!: Phaser.GameObjects.Arc;
  private bossBasePos = { x: 0, y: 0 };

  private heroSlots: HeroSlot[] = [];
  private debris: FloatingDebris[] = [];
  private state: ArenaSyncPayload | null = null;
  private pulseTime = 0;
  private lightningTimer = 0;
  private lastHeroKey = '';
  private lastPhase: 1 | 2 | 3 = 1;
  private lastBossShield = 0;
  private assetsReady = false;

  private stopSyncListener: (() => void) | null = null;
  private stopVfxListener: (() => void) | null = null;

  constructor() {
    super('BattleArenaScene');
  }

  preload(): void {
    const theme = getActiveTheme();
    this.load.image('arena_bg', theme.arenaBackground);

    for (const heroId of HERO_IDS) {
      const hero = getHeroPresentation(heroId);
      this.load.svg(`hero_${heroId}`, hero.fullSpritePath, { width: 256, height: 352 });
    }

    this.load.svg('boss_p1', 'assets/bosses/sovereign-p1.svg', { width: 320, height: 380 });
    this.load.svg('boss_p2', 'assets/bosses/sovereign-p2.svg', { width: 320, height: 380 });
    this.load.svg('boss_p3', 'assets/bosses/sovereign-p3.svg', { width: 320, height: 380 });

    this.load.svg('fx_portal', 'assets/effects/portal.svg', { width: 160, height: 160 });
    this.load.svg('fx_shield', 'assets/effects/shield-dome.svg', { width: 180, height: 180 });
  }

  create(): void {
    this.assetsReady = true;
    const { width, height } = this.scale;
    this.cameras.main.setBackgroundColor('#050812');

    // Layer 0: Multiverse Catastrophe Cityscape
    this.bgImage = this.add.image(width * 0.5, height * 0.5, 'arena_bg').setDepth(0);

    // Layer 1: Atmospheric Rim Wash & Rift Sky Glow
    this.atmosphereOverlay = this.add
      .rectangle(width * 0.5, height * 0.5, width, height, 0x040712, 0.28)
      .setDepth(1);
    this.skyGlow = this.add
      .circle(width * 0.5, height * 0.22, 160, 0x22d3ee, 0.14)
      .setDepth(2)
      .setBlendMode(Phaser.BlendModes.ADD);

    // Layer 2: Floating Ruin Debris in Sky
    for (let i = 0; i < 16; i++) {
      const dx = Math.random() * width;
      const dy = Math.random() * (height * 0.65);
      const w = 4 + Math.random() * 8;
      const h = 3 + Math.random() * 6;
      const rect = this.add
        .rectangle(dx, dy, w, h, i % 2 === 0 ? 0x334155 : 0x475569, 0.7)
        .setRotation(Math.random() * Math.PI)
        .setDepth(3);
      this.debris.push({
        rect,
        baseX: dx,
        baseY: dy,
        speed: 0.6 + Math.random() * 1.1,
        phase: Math.random() * Math.PI * 2,
      });
    }

    // Layer 3: Telegraph & VFX graphics layers
    this.telegraphGraphics = this.add.graphics().setDepth(8);
    this.vfxGraphics = this.add.graphics().setDepth(35);

    // Layer 4: Boss Monolith Container (Right Side)
    this.bossContainer = this.add.container(width * 0.76, height * 0.44).setDepth(14);
    this.bossShadow = this.add.ellipse(0, 88, 120, 26, 0x020617, 0.65);
    this.bossAura = this.add
      .circle(0, -10, 74, 0x10b981, 0.18)
      .setBlendMode(Phaser.BlendModes.ADD);
    this.bossSprite = this.add.image(0, 0, 'boss_p1');
    this.bossShieldImage = this.add
      .image(0, 0, 'fx_shield')
      .setAlpha(0)
      .setBlendMode(Phaser.BlendModes.ADD);
    this.bossContainer.add([
      this.bossShadow,
      this.bossAura,
      this.bossSprite,
      this.bossShieldImage,
    ]);

    this.state = getLatestArenaState();
    this.layoutArena(width, height);
    this.syncVisualState();

    this.stopSyncListener = onArenaSync((next) => {
      const prevPhase = this.state?.phase;
      this.state = next;
      this.syncVisualState();
      if (prevPhase !== 'battle' && next.phase === 'battle') {
        this.playBossIntro();
      }
    });

    this.stopVfxListener = onArenaVfx((vfx) => {
      this.playVfx(vfx);
    });

    this.scale.on('resize', this.handleResize, this);
    this.events.once('shutdown', this.cleanup, this);
    this.events.once('destroy', this.cleanup, this);
  }

  private cleanup(): void {
    this.scale.off('resize', this.handleResize, this);
    if (this.stopSyncListener) {
      this.stopSyncListener();
      this.stopSyncListener = null;
    }
    if (this.stopVfxListener) {
      this.stopVfxListener();
      this.stopVfxListener = null;
    }
  }

  private handleResize(size: Phaser.Structs.Size): void {
    if (!this.assetsReady) return;
    const width = Math.max(200, Math.floor(size.width || this.scale.width));
    const height = Math.max(200, Math.floor(size.height || this.scale.height));
    this.cameras.main.setSize(width, height);
    this.layoutArena(width, height);
  }

  private getSlotCoords(
    width: number,
    height: number,
    position: HeroPosition
  ): { x: number; y: number } {
    const compact = width < 640;
    const groundCenterY = compact ? height * 0.42 : height * 0.47;
    if (position === 'frontline') {
      return {
        x: compact ? width * 0.37 : width * 0.35,
        y: groundCenterY + (compact ? 16 : 18),
      };
    }
    if (position === 'middle') {
      return {
        x: compact ? width * 0.24 : width * 0.23,
        y: groundCenterY + 2,
      };
    }
    return {
      x: compact ? width * 0.11 : width * 0.12,
      y: groundCenterY - (compact ? 14 : 18),
    };
  }

  private layoutArena(width: number, height: number): void {
    this.cameras.main.setViewport(0, 0, width, height);
    this.cameras.main.setSize(width, height);

    const tex = this.textures.get('arena_bg').getSourceImage();
    const imgW = tex.width || 1280;
    const imgH = tex.height || 720;
    const coverScale = Math.max(width / imgW, height / imgH) * 1.03;
    this.bgImage.setPosition(width * 0.5, height * 0.5).setScale(coverScale);

    this.atmosphereOverlay.setPosition(width * 0.5, height * 0.5).setSize(width, height);
    this.skyGlow.setPosition(width * 0.5, height * 0.2);

    const compact = width < 640;
    const isBattle = this.state?.phase === 'battle' || this.state?.phase === 'result';

    const groundCenterY = compact ? height * 0.42 : height * 0.47;
    const bossScale = compact ? 0.36 : Math.min(0.7, Math.max(0.48, height / 1000));
    this.bossBasePos = {
      x: compact ? width * 0.78 : width * 0.76,
      y: groundCenterY - (compact ? 10 : 18),
    };
    this.bossContainer.setPosition(this.bossBasePos.x, this.bossBasePos.y);
    this.bossSprite.setScale(bossScale);
    this.bossShadow.setPosition(0, 145 * bossScale).setScale(bossScale * 1.15);
    this.bossShieldImage.setScale(bossScale * 1.45);
    this.bossAura.setScale(bossScale * 1.35);

    const heroScale = compact ? 0.245 : Math.min(0.48, Math.max(0.35, height / 1200));

    this.heroSlots.forEach((slot) => {
      const c = this.getSlotCoords(width, height, slot.position);
      slot.baseX = c.x;
      slot.baseY = c.y;
      slot.container.setPosition(c.x, c.y);
      slot.sprite.setScale(heroScale);
      slot.shadow.setPosition(0, 145 * heroScale).setScale(heroScale * 1.1);
      slot.targetAura.setPosition(0, 140 * heroScale).setScale(heroScale * 1.35);
      slot.ultHalo.setPosition(0, 0).setScale(heroScale * 1.45);
      slot.posBadge.setPosition(0, 162 * heroScale);
      slot.shieldDome.setScale(heroScale * 1.4);
    });

    this.atmosphereOverlay.setAlpha(isBattle ? 0.15 : 0.42);
  }

  private syncVisualState(): void {
    if (!this.assetsReady || !this.state) return;

    const { width, height } = this.scale;
    const isBattle = this.state.phase === 'battle' || this.state.phase === 'result';
    this.atmosphereOverlay.setAlpha(isBattle ? 0.16 : 0.44);

    const riftId: RiftModifierId = this.state.activeRift;
    const riftColor = hexToNumber(RIFT_MODIFIERS[riftId].color);
    const stability = this.state.stabilityPercent ?? 100;
    const glowColor = stability <= 34 ? 0xef4444 : stability <= 60 ? 0xf59e0b : riftColor;
    const glowAlpha = stability <= 34 ? 0.34 : stability <= 60 ? 0.26 : 0.2;
    this.skyGlow.setFillStyle(glowColor, glowAlpha);

    // Boss Phase texture, aura & phase banner announcement
    const phase = this.state.bossPhase;
    const bossTex = phase === 1 ? 'boss_p1' : phase === 2 ? 'boss_p2' : 'boss_p3';
    if (this.bossSprite.texture.key !== bossTex) {
      this.bossSprite.setTexture(bossTex);
    }
    if (phase !== this.lastPhase && isBattle) {
      this.lastPhase = phase;
      const bossInfo = getBossPresentation(this.state.bossId);
      this.cameras.main.flash(260, phase === 2 ? 168 : 239, 85, phase === 2 ? 247 : 68);
      this.spawnFloatingLabel(
        width * 0.5,
        height * 0.22,
        bossInfo.phaseTitles[phase - 1] ?? `PHASE ${phase}!`,
        phase === 2 ? '#c084fc' : '#fb7185'
      );
    } else {
      this.lastPhase = phase;
    }

    const bossAuraColor = phase === 1 ? 0x10b981 : phase === 2 ? 0xa855f7 : 0xf43f5e;
    this.bossAura.setFillStyle(bossAuraColor, 0.24);

    // Shield Shatter feedback when Doom's shield drops from >0 to 0
    if (this.lastBossShield > 0 && this.state.bossShield === 0 && isBattle) {
      this.spawnFloatingLabel(this.bossBasePos.x, this.bossBasePos.y - 68, 'SHIELD SHATTERED!', '#38bdf8');
      this.cameras.main.shake(120, 0.008);
    }
    this.lastBossShield = this.state.bossShield;
    this.bossShieldImage.setAlpha(this.state.bossShield > 0 ? 0.85 : 0);

    if (this.state.bossHp <= 0) {
      this.bossSprite.setAlpha(0.25);
    } else {
      this.bossSprite.setAlpha(1);
    }

    // Rebuild or reposition hero sprites if squad composition or order/formation changed
    const heroKey = this.state.heroes.map((h) => `${h.id}:${h.position}`).join(',');
    if (heroKey !== this.lastHeroKey) {
      this.lastHeroKey = heroKey;
      this.rebuildHeroes();
      this.layoutArena(width, height);
    }

    // Update living/KO/Block/Ult/Suppressed states on heroes
    const showSquadBlock = (this.state.squadBlock ?? 0) > 0;
    this.state.heroes.forEach((hState, idx) => {
      const slot = this.heroSlots[idx];
      if (!slot) return;
      if (!hState.alive) {
        slot.sprite.setTint(0x475569).setAlpha(0.45);
        slot.shieldDome.setAlpha(0);
        slot.ultHalo.setAlpha(0);
      } else {
        if (hState.suppressed) {
          slot.sprite.setTint(0xc084fc).setAlpha(0.95);
        } else if (hState.rage >= 4) {
          slot.sprite.setTint(0x86efac).setAlpha(1);
        } else {
          slot.sprite.clearTint().setAlpha(1);
        }
        slot.shieldDome.setAlpha(showSquadBlock ? 0.65 : 0);
        slot.ultHalo.setAlpha(hState.ultCharge >= 100 && isBattle ? 0.55 : 0);
      }
    });
  }

  private rebuildHeroes(): void {
    this.heroSlots.forEach((s) => s.container.destroy());
    this.heroSlots = [];

    const heroes = this.state?.heroes ?? [];
    heroes.forEach((hero, idx) => {
      const container = this.add.container(0, 0).setDepth(12 + (2 - idx));
      const shadow = this.add.ellipse(0, 75, 86, 20, 0x020617, 0.65);
      const targetAura = this.add
        .ellipse(0, 72, 96, 26, 0xef4444, 0)
        .setStrokeStyle(3, 0xfef08a, 0);
      const ultHalo = this.add
        .circle(0, 0, 56, 0xfacc15, 0)
        .setStrokeStyle(2.5, 0xfacc15, 0.9)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setAlpha(0);
      const sprite = this.add.image(0, 0, `hero_${hero.id}`);
      const shieldDome = this.add
        .image(0, 0, 'fx_shield')
        .setAlpha(0)
        .setBlendMode(Phaser.BlendModes.ADD);

      const posMeta = POSITION_LABELS[hero.position];
      const posBadge = this.add
        .text(0, 90, posMeta.text, {
          fontFamily: '"Chakra Petch", sans-serif',
          fontSize: '10px',
          fontStyle: 'bold',
          color: posMeta.color,
          backgroundColor: '#020617cc',
          padding: { x: 4, y: 1 },
        })
        .setOrigin(0.5);

      container.add([shadow, targetAura, ultHalo, sprite, shieldDome, posBadge]);

      this.tweens.add({
        targets: sprite,
        y: -5,
        duration: 1150 + idx * 160,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });

      this.heroSlots.push({
        id: hero.id,
        position: hero.position,
        container,
        sprite,
        shadow,
        targetAura,
        ultHalo,
        posBadge,
        shieldDome,
        baseX: 0,
        baseY: 0,
      });
    });
  }

  private playBossIntro(): void {
    const bossName = this.state ? getBossPresentation(this.state.bossId).displayName : 'DOCTOR DOOM';
    this.bossContainer.setScale(0.45).setAlpha(0);
    this.tweens.add({
      targets: this.bossContainer,
      scale: 1,
      alpha: 1,
      duration: 480,
      ease: 'Back.easeOut',
    });
    this.cameras.main.flash(240, 16, 185, 129);
    this.spawnFloatingLabel(
      this.bossBasePos.x,
      this.bossBasePos.y - 105,
      `${bossName.toUpperCase()} DESCENDS!`,
      '#34d399'
    );
  }

  private playVfx(vfx: ArenaVfxPayload): void {
    if (!this.assetsReady) return;
    const slot =
      vfx.heroId ? this.heroSlots.find((s) => s.id === vfx.heroId) : this.heroSlots[0];
    const originX = slot ? slot.baseX + 20 : this.scale.width * 0.24;
    const originY = slot ? slot.baseY - 12 : this.scale.height * 0.42;
    const targetX = this.bossBasePos.x - 16;
    const targetY = this.bossBasePos.y - 10;

    if (vfx.kind === 'ultimate') {
      const heroId = vfx.heroId ?? 'volt9';
      const heroPres = getHeroPresentation(heroId);
      const colorNum = hexToNumber(vfx.color ?? heroPres.primaryColor);

      if (slot) {
        this.tweens.add({
          targets: slot.container,
          x: slot.baseX + 64,
          y: slot.baseY - 14,
          duration: 150,
          yoyo: true,
          ease: 'Cubic.easeOut',
        });
      }

      // Dramatic camera focus zoom pulse (brief & non-blocking)
      this.cameras.main.zoomTo(1.07, 130, 'Cubic.easeOut');
      this.time.delayedCall(220, () => {
        if (this.cameras?.main) this.cameras.main.zoomTo(1, 220, 'Cubic.easeInOut');
      });
      this.cameras.main.flash(240, 250, 204, 21);
      this.cameras.main.shake(220, 0.015);

      this.drawLaserBeam(originX, originY, targetX, targetY, 0xffffff, colorNum);
      this.drawPortalBolt(targetX - 18, targetY - 20, targetX, targetY);
      this.drawSeismicSmash(targetX, targetY + 42);

      this.bossSprite.setTint(0xfef08a);
      this.time.delayedCall(160, () => {
        if (this.bossSprite.active) this.bossSprite.clearTint();
      });
      this.tweens.add({
        targets: this.bossContainer,
        x: this.bossBasePos.x + 22,
        duration: 85,
        yoyo: true,
        repeat: 2,
      });

      this.spawnFloatingLabel(
        this.scale.width * 0.5,
        this.scale.height * 0.28,
        vfx.label ?? 'ULTIMATE UNLEASHED!',
        vfx.color ?? '#facc15'
      );
    } else if (vfx.kind === 'attack' || vfx.kind === 'counter') {
      const heroId = vfx.heroId ?? 'volt9';
      const style = getHeroPresentation(heroId).vfxStyle;

      if (slot) {
        this.tweens.add({
          targets: slot.container,
          x: slot.baseX + 40,
          duration: 105,
          yoyo: true,
          ease: 'Cubic.easeOut',
        });
      }

      if (style === 'repulsor_beam') {
        this.drawLaserBeam(originX, originY, targetX, targetY, 0x38bdf8, 0xef4444);
      } else if (style === 'sky_lightning') {
        this.drawSkyLightning(targetX, targetY);
      } else if (style === 'eldritch_portal') {
        this.drawPortalBolt(originX + 26, originY, targetX, targetY);
      } else if (style === 'ground_smash') {
        this.drawSeismicSmash(targetX, targetY + 54);
      } else if (style === 'shield_throw') {
        this.drawShieldRicochet(originX, originY, targetX, targetY);
      } else {
        this.drawChaosHexBurst(originX, originY, targetX, targetY);
      }

      this.bossSprite.setTint(0xff9999);
      this.time.delayedCall(100, () => {
        if (this.bossSprite.active) this.bossSprite.clearTint();
      });
      this.tweens.add({
        targets: this.bossContainer,
        x: this.bossBasePos.x + 14,
        duration: 70,
        yoyo: true,
        repeat: 1,
      });
      this.cameras.main.shake(130, vfx.kind === 'counter' ? 0.011 : 0.006);

      this.spawnFloatingLabel(
        targetX,
        targetY - 70,
        vfx.label ?? (vfx.kind === 'counter' ? 'COUNTER!' : 'HIT!'),
        vfx.kind === 'counter' ? '#facc15' : '#ffffff'
      );
    } else if (vfx.kind === 'synergy') {
      const synColor = vfx.color ? hexToNumber(vfx.color) : 0xfacc15;
      this.drawLaserBeam(originX, originY, targetX, targetY, 0xffffff, synColor);
      this.drawPortalBolt(targetX - 30, targetY - 24, targetX, targetY);
      this.cameras.main.flash(200, 250, 204, 21);
      this.cameras.main.shake(170, 0.012);
      this.spawnFloatingLabel(
        this.scale.width * 0.52,
        this.scale.height * 0.25,
        vfx.label ?? 'TEAM-UP SYNERGY!',
        vfx.color ?? '#facc15'
      );
    } else if (vfx.kind === 'reposition') {
      this.heroSlots.forEach((s) => {
        this.tweens.add({
          targets: s.container,
          y: s.baseY - 12,
          duration: 110,
          yoyo: true,
        });
      });
      this.spawnFloatingLabel(
        this.scale.width * 0.25,
        this.scale.height * 0.28,
        vfx.label ?? 'FORMATION SWAP!',
        '#22d3ee'
      );
    } else if (vfx.kind === 'block') {
      this.heroSlots.forEach((s) => {
        this.tweens.add({
          targets: s.shieldDome,
          scale: s.shieldDome.scaleX * 1.15,
          duration: 180,
          yoyo: true,
        });
      });
      this.spawnFloatingLabel(originX + 10, originY - 60, vfx.label ?? 'SHIELD UP!', '#38bdf8');
    } else if (vfx.kind === 'heal') {
      this.heroSlots.forEach((s) => {
        const ring = this.add
          .circle(s.baseX, s.baseY, 18, 0x34d399, 0.55)
          .setDepth(32)
          .setBlendMode(Phaser.BlendModes.ADD);
        this.tweens.add({
          targets: ring,
          scale: 2.8,
          alpha: 0,
          duration: 400,
          onComplete: () => ring.destroy(),
        });
      });
      this.spawnFloatingLabel(originX + 10, originY - 60, vfx.label ?? 'RECOVER!', '#34d399');
    } else if (vfx.kind === 'boss_attack') {
      this.tweens.add({
        targets: this.bossContainer,
        x: this.bossBasePos.x - 42,
        duration: 130,
        yoyo: true,
        ease: 'Back.easeOut',
      });
      this.drawLaserBeam(targetX - 30, targetY, originX, originY, 0x10b981, 0xf43f5e);
      this.cameras.main.shake(190, 0.012);
      this.heroSlots.forEach((s) => {
        s.sprite.setTint(0xfca5a5);
        this.time.delayedCall(130, () => {
          if (s.sprite.active) s.sprite.clearTint();
        });
      });
      this.spawnFloatingLabel(originX + 30, originY - 75, vfx.label ?? 'DOOM STRIKE!', '#fb7185');
    } else if (vfx.kind === 'rift_shift') {
      this.cameras.main.flash(260, 168, 85, 247);
      this.cameras.main.shake(200, 0.009);
      this.spawnFloatingLabel(
        this.scale.width * 0.5,
        this.scale.height * 0.24,
        vfx.label ?? 'REALITY SHIFT!',
        '#e879f9'
      );
    } else if (vfx.kind === 'victory') {
      this.cameras.main.flash(360, 34, 211, 238);
      this.tweens.add({
        targets: this.bossContainer,
        alpha: 0.2,
        scale: 0.75,
        duration: 480,
      });
      this.spawnFloatingLabel(targetX, targetY - 80, 'DOCTOR DOOM DEFEATED!', '#22d3ee');
    } else if (vfx.kind === 'defeat') {
      this.cameras.main.flash(320, 239, 68, 68);
    }
  }

  private drawLaserBeam(
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    innerColor: number,
    outerColor: number
  ): void {
    this.vfxGraphics.clear();
    this.vfxGraphics.lineStyle(14, outerColor, 0.45);
    this.vfxGraphics.lineBetween(x1, y1, x2, y2);
    this.vfxGraphics.lineStyle(6, innerColor, 0.95);
    this.vfxGraphics.lineBetween(x1, y1, x2, y2);
    this.vfxGraphics.fillStyle(0xffffff, 0.9);
    this.vfxGraphics.fillCircle(x2, y2, 22);
    this.time.delayedCall(170, () => this.vfxGraphics.clear());
  }

  private drawSkyLightning(tx: number, ty: number): void {
    this.vfxGraphics.clear();
    const pts = [
      new Phaser.Math.Vector2(tx + 35, 0),
      new Phaser.Math.Vector2(tx - 24, ty * 0.32),
      new Phaser.Math.Vector2(tx + 18, ty * 0.62),
      new Phaser.Math.Vector2(tx, ty),
    ];
    this.vfxGraphics.lineStyle(12, 0x0284c7, 0.55);
    this.vfxGraphics.strokePoints(pts, false);
    this.vfxGraphics.lineStyle(5, 0xe0f2fe, 1);
    this.vfxGraphics.strokePoints(pts, false);
    this.vfxGraphics.fillStyle(0x38bdf8, 0.65);
    this.vfxGraphics.fillCircle(tx, ty, 32);
    this.time.delayedCall(190, () => this.vfxGraphics.clear());
  }

  private drawPortalBolt(px: number, py: number, tx: number, ty: number): void {
    const portal = this.add
      .image(px, py, 'fx_portal')
      .setScale(0.35)
      .setDepth(34)
      .setBlendMode(Phaser.BlendModes.ADD);
    this.tweens.add({
      targets: portal,
      angle: 160,
      scale: 0.72,
      alpha: 0,
      duration: 360,
      onComplete: () => portal.destroy(),
    });
    this.drawLaserBeam(px, py, tx, ty, 0xfef08a, 0xf59e0b);
  }

  private drawSeismicSmash(tx: number, ty: number): void {
    for (let i = 0; i < 2; i++) {
      const ring = this.add
        .ellipse(tx, ty, 40, 14, 0x22c55e, 0.35)
        .setStrokeStyle(4, 0x86efac, 0.95)
        .setDepth(33);
      this.tweens.add({
        targets: ring,
        scaleX: 4.5 - i,
        scaleY: 3.5 - i,
        alpha: 0,
        delay: i * 80,
        duration: 350,
        onComplete: () => ring.destroy(),
      });
    }
  }

  private drawShieldRicochet(x1: number, y1: number, x2: number, y2: number): void {
    const disc = this.add
      .circle(x1, y1, 18, 0xef4444, 0.95)
      .setStrokeStyle(4, 0x38bdf8, 1)
      .setDepth(36);
    this.tweens.add({
      targets: disc,
      x: x2,
      y: y2,
      duration: 145,
      yoyo: true,
      ease: 'Quad.easeInOut',
      onComplete: () => disc.destroy(),
    });
  }

  private drawChaosHexBurst(x1: number, y1: number, x2: number, y2: number): void {
    const orb = this.add
      .circle(x1, y1, 14, 0xf43f5e, 0.95)
      .setStrokeStyle(4, 0xfda4af, 1)
      .setDepth(36)
      .setBlendMode(Phaser.BlendModes.ADD);
    this.tweens.add({
      targets: orb,
      x: x2,
      y: y2,
      scale: 2.2,
      alpha: 0,
      duration: 230,
      ease: 'Cubic.easeIn',
      onComplete: () => orb.destroy(),
    });
  }

  private spawnFloatingLabel(x: number, y: number, text: string, color: string): void {
    const label = this.add
      .text(x, y, text, {
        fontFamily: 'Impact, "Arial Black", sans-serif',
        fontSize: '21px',
        color,
        stroke: '#020617',
        strokeThickness: 6,
      })
      .setOrigin(0.5)
      .setDepth(60);

    this.tweens.add({
      targets: label,
      y: y - 40,
      alpha: 0,
      scale: 1.18,
      duration: 720,
      ease: 'Cubic.easeOut',
      onComplete: () => label.destroy(),
    });
  }

  override update(_time: number, delta: number): void {
    if (!this.assetsReady) return;
    const stability = this.state?.stabilityPercent ?? 100;
    const instabilityFactor = stability <= 34 ? 2.2 : stability <= 60 ? 1.45 : 1;
    this.pulseTime += delta * 0.0028 * instabilityFactor;

    for (const d of this.debris) {
      d.rect.y = d.baseY + Math.sin(this.pulseTime * d.speed + d.phase) * (8 * instabilityFactor);
      d.rect.rotation += 0.004 * d.speed * instabilityFactor;
    }

    this.lightningTimer += delta;
    const lightningInterval = stability <= 34 ? 1900 : stability <= 60 ? 2900 : 4200;
    if (this.lightningTimer > lightningInterval) {
      this.lightningTimer = 0;
      this.skyGlow.setAlpha(stability <= 34 ? 0.52 : 0.38);
      this.tweens.add({
        targets: this.skyGlow,
        alpha: stability <= 34 ? 0.24 : 0.16,
        duration: 240,
      });
    }

    this.bossContainer.y = this.bossBasePos.y + Math.sin(this.pulseTime * 0.9) * 5;

    // Highlight targeted hero(es) & Ult ready halos
    this.telegraphGraphics.clear();
    if (this.state?.phase === 'battle' && this.state.intentDamage > 0) {
      const targetMode = this.state.intentTarget;
      const tauntHeroId = this.state.tauntHeroId;
      const livingIndices = this.state.heroes
        .map((h, i) => (h.alive ? i : -1))
        .filter((i) => i >= 0);

      let targeted: number[] = [];
      if (targetMode === 'all_heroes') targeted = livingIndices;
      else if (targetMode === 'front_and_mid') {
        targeted = [0, 1].filter((i) => this.state?.heroes[i]?.alive);
        if (targeted.length === 0 && livingIndices[0] !== undefined) targeted = [livingIndices[0]];
      } else if (tauntHeroId) {
        const tauntIdx = this.state.heroes.findIndex((h) => h.id === tauntHeroId && h.alive);
        if (tauntIdx >= 0) targeted = [tauntIdx];
      } else if (targetMode === 'frontliner' && livingIndices[0] !== undefined) {
        targeted = [livingIndices[0]];
      } else if (targetMode === 'lowest_hp' && livingIndices.length > 0) {
        let minIdx = livingIndices[0]!;
        for (const i of livingIndices) {
          if ((this.state.heroes[i]?.hp ?? 999) < (this.state.heroes[minIdx]?.hp ?? 999)) minIdx = i;
        }
        targeted = [minIdx];
      } else if (targetMode === 'highest_hp' && livingIndices.length > 0) {
        let maxIdx = livingIndices[0]!;
        for (const i of livingIndices) {
          if ((this.state.heroes[i]?.hp ?? 0) > (this.state.heroes[maxIdx]?.hp ?? 0)) maxIdx = i;
        }
        targeted = [maxIdx];
      } else if (targetMode === 'support' && livingIndices.length > 0) {
        targeted = [this.state.heroes[2]?.alive ? 2 : livingIndices[livingIndices.length - 1]!];
      }

      const glowAlpha = 0.25 + 0.3 * Math.abs(Math.sin(this.pulseTime * 2.5));
      const color = this.state.intentCounterable ? 0xf59e0b : 0xef4444;
      this.heroSlots.forEach((slot, idx) => {
        const heroState = this.state?.heroes[idx];
        if (heroState?.alive && heroState.ultCharge >= 100) {
          slot.ultHalo.setAlpha(0.35 + 0.3 * Math.abs(Math.sin(this.pulseTime * 3.2)));
        }
        if (targeted.includes(idx)) {
          slot.targetAura.setFillStyle(color, glowAlpha).setStrokeStyle(2.5, color, 0.85);
        } else {
          slot.targetAura.setFillStyle(color, 0).setStrokeStyle(0, color, 0);
        }
      });
    } else {
      this.heroSlots.forEach((slot) =>
        slot.targetAura.setFillStyle(0xef4444, 0).setStrokeStyle(0, 0xef4444, 0)
      );
    }
  }
}
