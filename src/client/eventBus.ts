import type {
  BossId,
  BossTargetMode,
  HeroId,
  HeroPosition,
  RiftModifierId,
} from '../shared/incursion/types';

export type ArenaHeroSync = {
  id: HeroId;
  position: HeroPosition;
  hp: number;
  maxHp: number;
  alive: boolean;
  ultCharge: number;
  rage: number;
  suppressed: boolean;
};

export type ArenaSyncPayload = {
  phase: 'splash' | 'briefing' | 'battle' | 'result';
  bossId: BossId;
  bossHp: number;
  bossMaxHp: number;
  bossShield: number;
  bossPhase: 1 | 2 | 3;
  activeRift: RiftModifierId;
  stabilityPercent: number;
  intentTarget: BossTargetMode;
  intentDamage: number;
  intentCounterable: boolean;
  tauntHeroId: HeroId | null;
  squadBlock: number;
  heroes: ArenaHeroSync[];
};

export type ArenaVfxPayload = {
  kind:
    | 'intro'
    | 'attack'
    | 'block'
    | 'heal'
    | 'counter'
    | 'synergy'
    | 'ultimate'
    | 'reposition'
    | 'boss_attack'
    | 'rift_shift'
    | 'victory'
    | 'defeat';
  heroId?: HeroId;
  label?: string;
  color?: string;
};

const ARENA_SYNC_EVENT = 'incursion:arenaSync';
const ARENA_VFX_EVENT = 'incursion:arenaVfx';
const INTEL_TOAST_EVENT = 'incursion:intelToast';

let latestArenaState: ArenaSyncPayload | null = null;

export function getLatestArenaState(): ArenaSyncPayload | null {
  return latestArenaState;
}

export function emitArenaSync(payload: ArenaSyncPayload): void {
  latestArenaState = payload;
  window.dispatchEvent(new CustomEvent(ARENA_SYNC_EVENT, { detail: payload }));
}

export function onArenaSync(handler: (payload: ArenaSyncPayload) => void): () => void {
  const listener = (event: Event): void => {
    if (event instanceof CustomEvent && event.detail) {
      handler(event.detail as ArenaSyncPayload);
    }
  };
  window.addEventListener(ARENA_SYNC_EVENT, listener);
  return () => window.removeEventListener(ARENA_SYNC_EVENT, listener);
}

export function emitArenaVfx(payload: ArenaVfxPayload): void {
  window.dispatchEvent(new CustomEvent(ARENA_VFX_EVENT, { detail: payload }));
}

export function onArenaVfx(handler: (payload: ArenaVfxPayload) => void): () => void {
  const listener = (event: Event): void => {
    if (event instanceof CustomEvent && event.detail) {
      handler(event.detail as ArenaVfxPayload);
    }
  };
  window.addEventListener(ARENA_VFX_EVENT, listener);
  return () => window.removeEventListener(ARENA_VFX_EVENT, listener);
}

export function emitIntelToast(message: string): void {
  window.dispatchEvent(new CustomEvent(INTEL_TOAST_EVENT, { detail: { message } }));
}

export function onIntelToast(handler: (message: string) => void): () => void {
  const listener = (event: Event): void => {
    if (event instanceof CustomEvent && typeof event.detail?.message === 'string') {
      handler(event.detail.message);
    }
  };
  window.addEventListener(INTEL_TOAST_EVENT, listener);
  return () => window.removeEventListener(INTEL_TOAST_EVENT, listener);
}
