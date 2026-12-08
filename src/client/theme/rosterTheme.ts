import {
  getThemeManifest,
  setActiveThemeId,
  type ThemeId,
  type ThemeManifest,
} from '../../shared/incursion/themeManifest';
import type { BossId, CardDefinition, CardKind, HeroId, MissionId, SynergyId } from '../../shared/incursion/types';

export type HeroPresentation = {
  id: HeroId;
  displayName: string;
  subtitle: string;
  archetypeTag: string;
  ultimateName: string;
  primaryColor: string;
  secondaryColor: string;
  fullSpritePath: string;
  portraitPath: string;
  vfxStyle: 'repulsor_beam' | 'sky_lightning' | 'eldritch_portal' | 'ground_smash' | 'shield_throw' | 'reality_hex';
  cardTitles: Record<string, string>;
};

export type BossPresentation = {
  id: BossId;
  displayName: string;
  title: string;
  lore: string;
  accentColor: string;
  phase1Sprite: string;
  phase2Sprite: string;
  phase3Sprite: string;
  portraitPath: string;
  phaseTitles: readonly [string, string, string];
  intentNames: Record<string, string>;
};

export type ThemeProfile = {
  id: ThemeId;
  title: string;
  savedHeadline: string;
  lostHeadline: string;
  reportTitle: string;
  sharePrompt: string;
  arenaBackground: string;
  heroes: Record<HeroId, HeroPresentation>;
  bosses: Record<BossId, BossPresentation>;
  manifest: ThemeManifest;
};

const HERO_VISUALS: Record<
  HeroId,
  {
    primaryColor: string;
    secondaryColor: string;
    fullSpritePath: string;
    portraitPath: string;
    vfxStyle: HeroPresentation['vfxStyle'];
  }
> = {
  volt9: {
    primaryColor: '#ef4444',
    secondaryColor: '#f59e0b',
    fullSpritePath: 'assets/heroes/volt9-full.svg',
    portraitPath: 'assets/heroes/volt9-portrait.svg',
    vfxStyle: 'repulsor_beam',
  },
  kestrel: {
    primaryColor: '#06b6d4',
    secondaryColor: '#dc2626',
    fullSpritePath: 'assets/heroes/kestrel-full.svg',
    portraitPath: 'assets/heroes/kestrel-portrait.svg',
    vfxStyle: 'sky_lightning',
  },
  vesper: {
    primaryColor: '#a855f7',
    secondaryColor: '#fbbf24',
    fullSpritePath: 'assets/heroes/vesper-full.svg',
    portraitPath: 'assets/heroes/vesper-portrait.svg',
    vfxStyle: 'eldritch_portal',
  },
  marrow: {
    primaryColor: '#22c55e',
    secondaryColor: '#9333ea',
    fullSpritePath: 'assets/heroes/marrow-full.svg',
    portraitPath: 'assets/heroes/marrow-portrait.svg',
    vfxStyle: 'ground_smash',
  },
  solaris: {
    primaryColor: '#3b82f6',
    secondaryColor: '#ef4444',
    fullSpritePath: 'assets/heroes/solaris-full.svg',
    portraitPath: 'assets/heroes/solaris-portrait.svg',
    vfxStyle: 'shield_throw',
  },
  riftblade: {
    primaryColor: '#f43f5e',
    secondaryColor: '#be123c',
    fullSpritePath: 'assets/heroes/riftblade-full.svg',
    portraitPath: 'assets/heroes/riftblade-portrait.svg',
    vfxStyle: 'reality_hex',
  },
};

const BOSS_VISUALS: Record<BossId, { accentColor: string }> = {
  chrono_veyl: { accentColor: '#10b981' },
  obsidian_maw: { accentColor: '#f59e0b' },
  nyx_zero: { accentColor: '#a855f7' },
  aether_ignis: { accentColor: '#ef4444' },
};

function buildThemeProfile(themeId?: ThemeId): ThemeProfile {
  const manifest = getThemeManifest(themeId);
  const heroes = {} as Record<HeroId, HeroPresentation>;
  for (const heroId of Object.keys(HERO_VISUALS) as HeroId[]) {
    const entry = manifest.heroes[heroId];
    const visual = HERO_VISUALS[heroId];
    heroes[heroId] = {
      id: heroId,
      displayName: entry.displayName,
      subtitle: entry.subtitle,
      archetypeTag: entry.archetypeTag,
      ultimateName: entry.ultimateName,
      cardTitles: entry.cardNames,
      ...visual,
    };
  }

  const bosses = {} as Record<BossId, BossPresentation>;
  for (const bossId of Object.keys(BOSS_VISUALS) as BossId[]) {
    const entry = manifest.bosses[bossId];
    bosses[bossId] = {
      id: bossId,
      displayName: entry.displayName,
      title: entry.title,
      lore: entry.lore,
      accentColor: BOSS_VISUALS[bossId].accentColor,
      phase1Sprite: 'assets/bosses/sovereign-p1.svg',
      phase2Sprite: 'assets/bosses/sovereign-p2.svg',
      phase3Sprite: 'assets/bosses/sovereign-p3.svg',
      portraitPath: 'assets/bosses/sovereign-portrait.svg',
      phaseTitles: entry.phaseTitles,
      intentNames: entry.intentNames,
    };
  }

  return {
    id: manifest.id,
    title: manifest.title,
    savedHeadline: manifest.savedHeadline,
    lostHeadline: manifest.lostHeadline,
    reportTitle: manifest.reportTitle,
    sharePrompt: manifest.sharePrompt,
    arenaBackground: 'assets/backgrounds/multiverse-arena.jpg',
    heroes,
    bosses,
    manifest,
  };
}

// Allow ?theme=public query override for testing public rights-cleared profile
if (typeof window !== 'undefined') {
  const params = new URLSearchParams(window.location.search);
  if (params.get('theme') === 'public') {
    setActiveThemeId('vanguard_public');
  }
}

export function getActiveTheme(): ThemeProfile {
  return buildThemeProfile();
}

export function setThemeMode(themeId: ThemeId): void {
  setActiveThemeId(themeId);
}

export function getHeroPresentation(heroId: HeroId): HeroPresentation {
  return getActiveTheme().heroes[heroId];
}

export function getBossPresentation(bossId: BossId): BossPresentation {
  return getActiveTheme().bosses[bossId];
}

export function getThemedCardTitle(card: CardDefinition): string {
  return getHeroPresentation(card.heroId).cardTitles[card.id] ?? card.name;
}

export function getThemedSynergyName(synergyId: SynergyId, fallback: string): string {
  return getActiveTheme().manifest.synergyNames[synergyId] ?? fallback;
}

export function getThemedMissionMeta(missionId: MissionId) {
  return getActiveTheme().manifest.missionMeta[missionId];
}

export function getCardArtPath(cardId: string): string {
  return `assets/cards/${cardId}.svg`;
}

export type CardTierStyle = {
  label: string;
  frameColor: string;
  badgeBg: string;
  isUltimate: boolean;
};

export function getCardTierStyle(card: CardDefinition): CardTierStyle {
  const map: Record<CardKind, { label: string; frameColor: string; badgeBg: string }> = {
    attack: { label: 'ATTACK', frameColor: '#ef4444', badgeBg: '#dc2626' },
    defense: { label: 'DEFENSE', frameColor: '#3b82f6', badgeBg: '#2563eb' },
    support: { label: 'COMMAND', frameColor: '#10b981', badgeBg: '#059669' },
    counter: { label: 'COUNTER', frameColor: '#f59e0b', badgeBg: '#d97706' },
    control: { label: 'CONTROL', frameColor: '#a855f7', badgeBg: '#7e22ce' },
    tactical: { label: 'TACTICAL', frameColor: '#22d3ee', badgeBg: '#0891b2' },
  };
  return { ...map[card.kind], isUltimate: false };
}

export const HERO_DISPLAY_ORDER: readonly HeroId[] = [
  'volt9',
  'kestrel',
  'marrow',
  'vesper',
  'solaris',
  'riftblade',
];
