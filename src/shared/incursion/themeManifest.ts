import type { BossId, HeroId, MissionId, SynergyId } from './types';

export type ThemeId = 'battleworld_doomsday' | 'vanguard_public';

export type HeroThemeEntry = {
  id: HeroId;
  displayName: string;
  subtitle: string;
  archetypeTag: string;
  ultimateName: string;
  cardNames: Record<string, string>;
};

export type BossThemeEntry = {
  id: BossId;
  displayName: string;
  title: string;
  lore: string;
  phaseTitles: readonly [string, string, string];
  intentNames: Record<string, string>;
};

export type ThemeManifest = {
  id: ThemeId;
  title: string;
  subtitle: string;
  savedHeadline: string;
  lostHeadline: string;
  reportTitle: string;
  sharePrompt: string;
  heroes: Record<HeroId, HeroThemeEntry>;
  bosses: Record<BossId, BossThemeEntry>;
  synergyNames: Record<SynergyId, string>;
  missionMeta: Record<MissionId, { title: string; briefing: string; primaryObjective: string }>;
};

export const BATTLEWORLD_DOOMSDAY_MANIFEST: ThemeManifest = {
  id: 'battleworld_doomsday',
  title: 'BATTLEWORLD: DOOMSDAY',
  subtitle: 'Multiverse Tactical Boss Battle',
  savedHeadline: 'BATTLEWORLD SAVED!',
  lostHeadline: 'BATTLEWORLD SHATTERED',
  reportTitle: 'BATTLEWORLD: DOOMSDAY',
  sharePrompt: 'Can you outsmart Doctor Doom today?',
  heroes: {
    volt9: {
      id: 'volt9',
      displayName: 'Iron Man',
      subtitle: 'Genius Armored Avenger',
      archetypeTag: 'ENERGY / RANGED',
      ultimateName: 'Maximum Firepower',
      cardNames: {
        volt_arc: 'Repulsor Blast',
        volt_emp: 'Unibeam',
        volt_turret: 'Nano Shield',
        volt_overload: 'Maximum Firepower',
      },
    },
    kestrel: {
      id: 'kestrel',
      displayName: 'Thor',
      subtitle: 'God of Thunder',
      archetypeTag: 'BURST / LIGHTNING',
      ultimateName: 'God of Thunder',
      cardNames: {
        kestrel_jab: 'Mjolnir Strike',
        kestrel_volley: 'Lightning Storm',
        kestrel_feint: 'Asgardian Might',
        kestrel_finisher: 'God of Thunder',
      },
    },
    marrow: {
      id: 'marrow',
      displayName: 'Hulk',
      subtitle: 'The Unstoppable Goliath',
      archetypeTag: 'RAGE BRUISER',
      ultimateName: 'Worldbreaker',
      cardNames: {
        marrow_mend: 'Hulk Smash',
        marrow_toxin: 'Thunderclap',
        marrow_adrenal: 'Gamma Rage',
        marrow_overdrive: 'Worldbreaker',
      },
    },
    vesper: {
      id: 'vesper',
      displayName: 'Doctor Strange',
      subtitle: 'Sorcerer Supreme',
      archetypeTag: 'MYSTIC CONTROL',
      ultimateName: 'Master of the Mystic Arts',
      cardNames: {
        vesper_stasis: 'Mystic Shield',
        vesper_siphon: 'Crimson Bands',
        vesper_lance: 'Mirror Dimension',
        vesper_paradox: 'Master of the Mystic Arts',
      },
    },
    solaris: {
      id: 'solaris',
      displayName: 'Captain America',
      subtitle: 'First Avenger Commander',
      archetypeTag: 'SHIELD / COMMAND',
      ultimateName: 'Avengers Assemble',
      cardNames: {
        solaris_bulwark: 'Shield Throw',
        solaris_flare: 'Vibranium Guard',
        solaris_prism: 'Tactical Command',
        solaris_nova: 'Avengers Assemble',
      },
    },
    riftblade: {
      id: 'riftblade',
      displayName: 'Scarlet Witch',
      subtitle: 'Chaos Reality Weaver',
      archetypeTag: 'CHAOS / DEBUFF',
      ultimateName: 'No More Reality',
      cardNames: {
        rift_slash: 'Hex Bolt',
        rift_pact: 'Chaos Magic',
        rift_step: 'Reality Warp',
        rift_severance: 'No More Reality',
      },
    },
  },
  bosses: {
    chrono_veyl: {
      id: 'chrono_veyl',
      displayName: 'Doctor Doom',
      title: 'Lord of Battleworld',
      lore: 'Clad in Latverian titanium and Sorcerer Supreme runes, Victor von Doom bends colliding Earths to his will.',
      phaseTitles: [
        'Phase 1: Armored Conqueror',
        'Phase 2: Master of Sorcery',
        'Phase 3: God Emperor',
      ],
      intentNames: {
        doom_wrath: "Doom's Wrath",
        arcane_barrier: 'Arcane Barrier',
        power_suppression: 'Power Suppression',
        mystic_barrage: 'Mystic Barrage',
        dooms_judgment: "Doom's Judgment",
        reality_fracture: 'Reality Fracture',
        battleworld_collapse: 'Battleworld Collapse',
      },
    },
    obsidian_maw: {
      id: 'obsidian_maw',
      displayName: 'Doctor Doom',
      title: 'Lord of the Iron Citadel',
      lore: 'Draws upon forged vibranium-doomsday armor to crush frontal assaults and fortify Battleworld.',
      phaseTitles: [
        'Phase 1: Armored Conqueror',
        'Phase 2: Master of Sorcery',
        'Phase 3: God Emperor',
      ],
      intentNames: {
        doom_wrath: "Doom's Wrath",
        arcane_barrier: 'Arcane Barrier',
        power_suppression: 'Power Suppression',
        mystic_barrage: 'Mystic Barrage',
        dooms_judgment: "Doom's Judgment",
        reality_fracture: 'Reality Fracture',
        battleworld_collapse: 'Battleworld Collapse',
      },
    },
    nyx_zero: {
      id: 'nyx_zero',
      displayName: 'Doctor Doom',
      title: 'Sorcerer Supreme of Doomstadt',
      lore: 'Channels forbidden Vishanti & Chaos sigils to suppress Avenger technology and fracture reality.',
      phaseTitles: [
        'Phase 1: Armored Conqueror',
        'Phase 2: Master of Sorcery',
        'Phase 3: God Emperor',
      ],
      intentNames: {
        doom_wrath: "Doom's Wrath",
        arcane_barrier: 'Arcane Barrier',
        power_suppression: 'Power Suppression',
        mystic_barrage: 'Mystic Barrage',
        dooms_judgment: "Doom's Judgment",
        reality_fracture: 'Reality Fracture',
        battleworld_collapse: 'Battleworld Collapse',
      },
    },
    aether_ignis: {
      id: 'aether_ignis',
      displayName: 'Doctor Doom',
      title: 'God Emperor of Battleworld',
      lore: 'Stands at the nexus of collapsing universes, daring Earth’s Mightiest Heroes to stop Battleworld Collapse.',
      phaseTitles: [
        'Phase 1: Armored Conqueror',
        'Phase 2: Master of Sorcery',
        'Phase 3: God Emperor',
      ],
      intentNames: {
        doom_wrath: "Doom's Wrath",
        arcane_barrier: 'Arcane Barrier',
        power_suppression: 'Power Suppression',
        mystic_barrage: 'Mystic Barrage',
        dooms_judgment: "Doom's Judgment",
        reality_fracture: 'Reality Fracture',
        battleworld_collapse: 'Battleworld Collapse',
      },
    },
  },
  synergyNames: {
    overcharged_beam: 'Unibeam Overdrive',
    meteor_impact: 'Shield & Smash',
    reality_fracture: 'Chaos Sanctum',
    reflective_barrage: 'Avengers Deflection',
    thunderquake: 'Thunderclap Storm',
    dimensional_strike: 'Quantum Sling Ring',
    chaos_tempest: 'Hex-Forged Lightning',
  },
  missionMeta: {
    blitz_collapse: {
      title: 'INCURSION COUNTDOWN',
      briefing: 'Two Earths collide in 5 turns. Break Doctor Doom before Battleworld collapses.',
      primaryObjective: 'Defeat Doctor Doom within 5 turns.',
    },
    cataclysm_endure: {
      title: "DOOM'S CATACLYSM",
      briefing: 'Doctor Doom opens with Arcane Barrier and charges a lethal strike. Counter and shatter his guard.',
      primaryObjective: 'Survive the barrage and defeat Doctor Doom in 7 turns.',
    },
    protect_vip: {
      title: 'ANCHOR OF EARTH-616',
      briefing: 'Your Frontline hero holds the Battleworld Life Raft beacon. Do not let Slot 1 fall!',
      primaryObjective: 'Defeat Doctor Doom in 6 turns without losing Frontline Hero #1.',
    },
    low_power: {
      title: 'STARK GRID BLACKOUT',
      briefing: 'Latverian EMP dampens squad Energy to 2 per turn. Chain Iron Man / Cap refunds & 0-cost synergies.',
      primaryObjective: 'Win with 2 base Energy/turn within 6 turns.',
    },
    synergy_surge: {
      title: 'AVENGERS CONVERGENCE',
      briefing: 'Multiverse rifts amplify paired hero combos by +50% against armored Doctor Doom.',
      primaryObjective: 'Defeat 135 HP Doctor Doom within 5 turns.',
    },
    critical_recovery: {
      title: 'ASHES OF BATTLEWORLD',
      briefing: 'Your squad drops in battered at 55% HP. Use formation swaps, shields, and Hulk’s Rage to turn the tide.',
      primaryObjective: 'Recover from 55% starting HP and defeat Doctor Doom in 6 turns.',
    },
    apex_conqueror: {
      title: 'GOD EMPEROR DOOM',
      briefing: 'Full 4-Energy Avengers deployment against God Emperor Doom at the heart of Castle Doom.',
      primaryObjective: 'Defeat 160 HP God Emperor Doom within 7 turns.',
    },
  },
};

export const PUBLIC_SUBMISSION_MANIFEST: ThemeManifest = {
  id: 'vanguard_public',
  title: 'INCursion: Last Stand',
  subtitle: 'Daily Tactical Boss Puzzle',
  savedHeadline: 'UNIVERSE SAVED!',
  lostHeadline: 'TIMELINE SHATTERED',
  reportTitle: 'INCursion: Last Stand',
  sharePrompt: 'Can you save this universe?',
  heroes: {
    volt9: {
      id: 'volt9',
      displayName: 'IRONWARD',
      subtitle: 'Arc-Armored Tech Sentinel',
      archetypeTag: 'ENERGY / RANGED',
      ultimateName: 'Maximum Overdrive',
      cardNames: {
        volt_arc: 'Arc Pulse',
        volt_emp: 'Focus Beam',
        volt_turret: 'Nano Aegis',
        volt_overload: 'Maximum Overdrive',
      },
    },
    kestrel: {
      id: 'kestrel',
      displayName: 'STORMBREAKER',
      subtitle: 'Thunder-Forged Sky Warrior',
      archetypeTag: 'BURST / LIGHTNING',
      ultimateName: 'Sky Sovereign',
      cardNames: {
        kestrel_jab: 'Hammer Strike',
        kestrel_volley: 'Tempest Arc',
        kestrel_feint: 'Stormward Might',
        kestrel_finisher: 'Sky Sovereign',
      },
    },
    marrow: {
      id: 'marrow',
      displayName: 'COLOSSUS REX',
      subtitle: 'Gamma-Bio Juggernaut',
      archetypeTag: 'RAGE BRUISER',
      ultimateName: 'Tectonic Break',
      cardNames: {
        marrow_mend: 'Titan Smash',
        marrow_toxin: 'Shockwave Clap',
        marrow_adrenal: 'Adrenal Fury',
        marrow_overdrive: 'Tectonic Break',
      },
    },
    vesper: {
      id: 'vesper',
      displayName: 'ARCHON ASTRAL',
      subtitle: 'Master of Multiverse Portals',
      archetypeTag: 'MYSTIC CONTROL',
      ultimateName: 'Astral Supremacy',
      cardNames: {
        vesper_stasis: 'Astral Barrier',
        vesper_siphon: 'Binding Sigils',
        vesper_lance: 'Mirror Rift',
        vesper_paradox: 'Astral Supremacy',
      },
    },
    solaris: {
      id: 'solaris',
      displayName: 'AEGIS PRIME',
      subtitle: 'Shield Tactical Commander',
      archetypeTag: 'SHIELD / COMMAND',
      ultimateName: 'Vanguard Unite',
      cardNames: {
        solaris_bulwark: 'Aegis Throw',
        solaris_flare: 'Bastion Guard',
        solaris_prism: 'Tactical Command',
        solaris_nova: 'Vanguard Unite',
      },
    },
    riftblade: {
      id: 'riftblade',
      displayName: 'SCARLET HEX',
      subtitle: 'Reality-Warping Chaos Mage',
      archetypeTag: 'CHAOS / DEBUFF',
      ultimateName: 'Probability Collapse',
      cardNames: {
        rift_slash: 'Chaos Bolt',
        rift_pact: 'Entropy Hex',
        rift_step: 'Reality Shift',
        rift_severance: 'Probability Collapse',
      },
    },
  },
  bosses: {
    chrono_veyl: {
      id: 'chrono_veyl',
      displayName: 'SOVEREIGN VEYL',
      title: 'Iron Emperor of Shattered Timelines',
      lore: 'Clad in dimensional steel and a sorcerer mantle, Veyl bends colliding timelines to conquer Earth-Zero.',
      phaseTitles: [
        'Phase 1: Armored Conqueror',
        'Phase 2: Master of Sorcery',
        'Phase 3: Apex Emperor',
      ],
      intentNames: {
        doom_wrath: "Sovereign's Wrath",
        arcane_barrier: 'Arcane Barrier',
        power_suppression: 'Power Suppression',
        mystic_barrage: 'Mystic Barrage',
        dooms_judgment: "Emperor's Judgment",
        reality_fracture: 'Reality Fracture',
        battleworld_collapse: 'Timeline Collapse',
      },
    },
    obsidian_maw: {
      id: 'obsidian_maw',
      displayName: 'SOVEREIGN KRON',
      title: 'Armored Conqueror of Obsidian Earth',
      lore: 'Commands gravity-forged armor and an emerald rift cloak, crushing fractured worlds under iron decree.',
      phaseTitles: [
        'Phase 1: Armored Conqueror',
        'Phase 2: Master of Sorcery',
        'Phase 3: Apex Emperor',
      ],
      intentNames: {
        doom_wrath: "Sovereign's Wrath",
        arcane_barrier: 'Arcane Barrier',
        power_suppression: 'Power Suppression',
        mystic_barrage: 'Mystic Barrage',
        dooms_judgment: "Emperor's Judgment",
        reality_fracture: 'Reality Fracture',
        battleworld_collapse: 'Timeline Collapse',
      },
    },
    nyx_zero: {
      id: 'nyx_zero',
      displayName: 'SOVEREIGN NYX',
      title: 'Singularity Architect of Earth-999',
      lore: 'A cold iron-masked warlord fusing cyber-sorcery with multiverse singularity power.',
      phaseTitles: [
        'Phase 1: Armored Conqueror',
        'Phase 2: Master of Sorcery',
        'Phase 3: Apex Emperor',
      ],
      intentNames: {
        doom_wrath: "Sovereign's Wrath",
        arcane_barrier: 'Arcane Barrier',
        power_suppression: 'Power Suppression',
        mystic_barrage: 'Mystic Barrage',
        dooms_judgment: "Emperor's Judgment",
        reality_fracture: 'Reality Fracture',
        battleworld_collapse: 'Timeline Collapse',
      },
    },
    aether_ignis: {
      id: 'aether_ignis',
      displayName: 'SOVEREIGN IGNIS',
      title: 'Crimson Rift Emperor',
      lore: 'Drives colliding universes together from atop an armored citadel bathed in cosmic fire.',
      phaseTitles: [
        'Phase 1: Armored Conqueror',
        'Phase 2: Master of Sorcery',
        'Phase 3: Apex Emperor',
      ],
      intentNames: {
        doom_wrath: "Sovereign's Wrath",
        arcane_barrier: 'Arcane Barrier',
        power_suppression: 'Power Suppression',
        mystic_barrage: 'Mystic Barrage',
        dooms_judgment: "Emperor's Judgment",
        reality_fracture: 'Reality Fracture',
        battleworld_collapse: 'Timeline Collapse',
      },
    },
  },
  synergyNames: {
    overcharged_beam: 'Overcharged Beam',
    meteor_impact: 'Meteor Impact',
    reality_fracture: 'Reality Fracture',
    reflective_barrage: 'Reflective Barrage',
    thunderquake: 'Thunderquake',
    dimensional_strike: 'Dimensional Strike',
    chaos_tempest: 'Chaos Tempest',
  },
  missionMeta: {
    blitz_collapse: {
      title: 'FIVE-TURN COLLAPSE',
      briefing: 'This universe collapses in 5 turns. Unleash rapid combo bursts before the rift closes.',
      primaryObjective: 'Defeat the Sovereign within 5 turns.',
    },
    cataclysm_endure: {
      title: 'CATACLYSM PROTOCOL',
      briefing: 'The Sovereign opens behind Arcane Barrier and surging strike power. Counter and outlast.',
      primaryObjective: 'Survive the barrage and defeat the Sovereign in 7 turns.',
    },
    protect_vip: {
      title: 'VIP EXTRACTION',
      briefing: 'Your Frontline hero anchors the rescue beacon. If Slot 1 falls, the timeline is lost!',
      primaryObjective: 'Defeat the Sovereign in 6 turns without losing Frontline Hero #1.',
    },
    low_power: {
      title: 'POWER GRID BLACKOUT',
      briefing: 'Rift interference drains squad Energy to 2 per turn. Chain 0-cost and Energy-refund cards!',
      primaryObjective: 'Win with 2 base Energy/turn within 6 turns.',
    },
    synergy_surge: {
      title: 'RESONANCE OVERDRIVE',
      briefing: 'Cross-hero synergy combos deal +50% amplified output against a fortified Sovereign.',
      primaryObjective: 'Shatter the 135 HP Sovereign within 5 turns.',
    },
    critical_recovery: {
      title: 'EDGE OF DEFEAT',
      briefing: 'Your squad drops in bruised at 55% HP. Use formation swaps, shields, and Rage to turn the tide!',
      primaryObjective: 'Recover from 55% starting HP and defeat the Sovereign in 6 turns.',
    },
    apex_conqueror: {
      title: 'APEX CONQUEROR',
      briefing: 'Overcharged 4-Energy squad deployment against a 160 HP Multiverse Emperor.',
      primaryObjective: 'Defeat the 160 HP Apex Boss within 7 turns.',
    },
  },
};

export const DEFAULT_THEME_ID: ThemeId = 'battleworld_doomsday';

let activeThemeId: ThemeId = DEFAULT_THEME_ID;

export function getActiveThemeId(): ThemeId {
  return activeThemeId;
}

export function setActiveThemeId(themeId: ThemeId): void {
  activeThemeId = themeId;
}

export function getThemeManifest(themeId: ThemeId = activeThemeId): ThemeManifest {
  return themeId === 'vanguard_public' ? PUBLIC_SUBMISSION_MANIFEST : BATTLEWORLD_DOOMSDAY_MANIFEST;
}
