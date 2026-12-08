export type HeroId =
  | 'solaris'
  | 'kestrel'
  | 'vesper'
  | 'marrow'
  | 'volt9'
  | 'riftblade';

export type HeroRole =
  | 'Vanguard'
  | 'Striker'
  | 'Controller'
  | 'Support'
  | 'Tactician'
  | 'Assassin';

export type HeroPosition = 'frontline' | 'middle' | 'support';

export type CardKind = 'attack' | 'defense' | 'control' | 'support' | 'counter' | 'tactical';

export type CardDefinition = {
  id: string;
  heroId: HeroId;
  name: string;
  cost: number;
  kind: CardKind;
  summary: string;
  damage?: number;
  hits?: number;
  block?: number;
  heal?: number;
  healAll?: number;
  energyGain?: number;
  energyIfUnshieldedOrBackline?: number;
  draw?: number;
  burn?: number;
  corrosion?: number;
  vulnerable?: number;
  weak?: number;
  pierceShield?: boolean;
  ultGainBonus?: number;
  rageGain?: number;
  scaleWithRage?: boolean;
  tauntProtect?: boolean;
  coordinatedBoost?: number;
  realityWarp?: boolean;
  reflectPercent?: number;
  counterDamage?: number;
  parryPercent?: number;
  bonusIfHeavyIntent?: number;
  bonusIfVulnOrShield?: number;
  interruptIfChargeOrSuppression?: boolean;
  consumeOverchargeBonus?: number;
};

export type UltimateDefinition = {
  id: string;
  heroId: HeroId;
  name: string;
  summary: string;
  damage?: number;
  hits?: number;
  pierceShield?: boolean;
  block?: number;
  healLowest?: number;
  healAll?: number;
  vulnerable?: number;
  weak?: number;
  energyGain?: number;
  stripAllShield?: boolean;
  interruptsBoss?: boolean;
  parryPercent?: number;
  teamStrikeEach?: number;
  rageDoubleScale?: boolean;
};

export type HeroDefinition = {
  id: HeroId;
  codename: string;
  title: string;
  role: HeroRole;
  maxHp: number;
  accentColor: string;
  badgeText: string;
  passiveName: string;
  passiveDescription: string;
  bestPosition: HeroPosition;
  cardIds: readonly [string, string, string];
  ultimateId: string;
};

export type BossId = 'chrono_veyl' | 'obsidian_maw' | 'nyx_zero' | 'aether_ignis';

export type RiftModifierId =
  | 'chrono_acceleration'
  | 'volatile_feedback'
  | 'gravity_anchor'
  | 'aether_resonance'
  | 'singularity_surge'
  | 'entropy_veil';

export type RiftModifierDefinition = {
  id: RiftModifierId;
  name: string;
  badge: string;
  color: string;
  ruleText: string;
};

export type MissionId =
  | 'blitz_collapse'
  | 'cataclysm_endure'
  | 'protect_vip'
  | 'low_power'
  | 'synergy_surge'
  | 'critical_recovery'
  | 'apex_conqueror';

export type MissionDifficulty = 'Standard' | 'Tactical' | 'Puzzle' | 'Hard' | 'Apex';

export type BossIntentKey =
  | 'doom_wrath'
  | 'arcane_barrier'
  | 'power_suppression'
  | 'mystic_barrage'
  | 'dooms_judgment'
  | 'reality_fracture'
  | 'battleworld_collapse';

export type MissionDefinition = {
  id: MissionId;
  title: string;
  briefing: string;
  primaryObjective: string;
  bonusObjective: string;
  difficulty: MissionDifficulty;
  maxTurns: number;
  bossHp: number;
  baseEnergy: number;
  turn1BonusEnergy: number;
  startingBlock: number;
  startingHpRatio: number;
  bossOpeningShield: number;
  bossIntentDamageBonus: number;
  synergyMultiplier: number;
  vipSlotIndex: number | null;
  openingIntentKey: BossIntentKey;
  recommendedTeam: readonly [HeroId, HeroId, HeroId];
};

export type SynergyId =
  | 'overcharged_beam'
  | 'meteor_impact'
  | 'reality_fracture'
  | 'reflective_barrage'
  | 'thunderquake'
  | 'dimensional_strike'
  | 'chaos_tempest';

export type SynergyDefinition = {
  id: SynergyId;
  name: string;
  heroes: readonly [HeroId, HeroId];
  tag: string;
  color: string;
  description: string;
  bonusDamage: number;
  pierceShield?: boolean;
  bonusBlock?: number;
  healLowest?: number;
  applyVulnerable?: number;
  applyWeak?: number;
  applyBurn?: number;
  stripBossShield?: number;
  energyRefund?: number;
  drawCards?: number;
  ultBoostBoth?: number;
};

export type BossIntentKind =
  | 'single_strike'
  | 'sweeping_aoe'
  | 'shield_slam'
  | 'charged_annihilation'
  | 'rift_overclock'
  | 'suppression_hex'
  | 'reality_shift';

export type BossTargetMode =
  | 'frontliner'
  | 'middle'
  | 'support'
  | 'lowest_hp'
  | 'highest_hp'
  | 'front_and_mid'
  | 'all_heroes'
  | 'self';

export type BossIntent = {
  id: BossIntentKey;
  name: string;
  kind: BossIntentKind;
  target: BossTargetMode;
  damage: number;
  shieldGain: number;
  counterable: boolean;
  suppressHero?: boolean;
  fractureRift?: boolean;
  description: string;
};

export type BossDefinition = {
  id: BossId;
  name: string;
  title: string;
  archetype: string;
  maxHp: number;
  accentColor: string;
  lore: string;
  phaseTitles: readonly [string, string, string];
  intentPool: readonly BossIntent[];
};

export type DailyEncounter = {
  dateKey: string;
  challengeNumber: number;
  seed: string;
  missionId: MissionId;
  bossId: BossId;
  bossMaxHp: number;
  maxTurns: number;
  phaseRifts: readonly [RiftModifierId, RiftModifierId, RiftModifierId];
  featuredHeroOrder: readonly HeroId[];
};

export type HeroBattleState = {
  id: HeroId;
  position: HeroPosition;
  hp: number;
  maxHp: number;
  alive: boolean;
  ultCharge: number;
  rage: number;
  suppressedTurns: number;
  ultUsedCount: number;
};

export type CardInstance = {
  instanceId: string;
  cardId: string;
  heroId: HeroId;
};

export type BossStatuses = {
  burn: number;
  corrosion: number;
  vulnerable: number;
  weak: number;
};

export type CombatLogEntry = {
  turn: number;
  actor: 'player' | 'boss' | 'rift' | 'synergy' | 'ultimate' | 'system';
  text: string;
};

export type TurnRecord = {
  turn: number;
  damageDealt: number;
  synergiesTriggered: number;
  countersTriggered: number;
  ultimatesTriggered: number;
  heroKod: boolean;
  emoji: string;
};

export type BattleStatus = 'active' | 'victory' | 'defeat';

export type RunMode = 'ranked' | 'practice';

export type MedalTier = 'gold' | 'silver' | 'bronze' | 'none';

export type BattleState = {
  dateKey: string;
  challengeNumber: number;
  seed: string;
  mode: RunMode;
  missionId: MissionId;
  vipSlotIndex: number | null;
  synergyMultiplier: number;
  bossIntentDamageBonus: number;
  turn: number;
  maxTurns: number;
  status: BattleStatus;
  defeatReason: string | null;
  energy: number;
  maxEnergy: number;
  squadBlock: number;
  parryPercent: number;
  parryCounterDamage: number;
  reflectBossPercent: number;
  tauntHeroId: HeroId | null;
  overcharge: number;
  coordinatedBoost: number;
  chaosBlessingActive: boolean;
  repositionUsedThisTurn: boolean;
  cardsPlayedThisTurn: number;
  totalCardsPlayed: number;
  heroesPlayedThisTurn: HeroId[];
  synergiesTriggeredThisTurn: SynergyId[];
  synergiesTriggered: number;
  synergyNamesUsed: string[];
  lastTriggeredSynergy: SynergyDefinition | null;
  lastUltimateHeroId: HeroId | null;
  ultimatesUsed: number;
  ultimatesThisTurn: number;
  damageDealtTotal: number;
  damageDealtThisTurn: number;
  countersTriggered: number;
  countersThisTurn: number;
  combosTriggered: number;
  heroKodThisTurn: boolean;
  turnHistory: TurnRecord[];
  heroes: HeroBattleState[];
  bossId: BossId;
  bossHp: number;
  bossMaxHp: number;
  bossShield: number;
  bossPhase: 1 | 2 | 3;
  bossStatuses: BossStatuses;
  bossIntent: BossIntent;
  bossIntentInterrupted: boolean;
  bossDamageReductionPercent: number;
  suppressedHeroId: HeroId | null;
  phaseRifts: readonly [RiftModifierId, RiftModifierId, RiftModifierId];
  activeRift: RiftModifierId;
  drawPile: CardInstance[];
  hand: CardInstance[];
  discardPile: CardInstance[];
  rngCounter: number;
  log: CombatLogEntry[];
};

export type PlayerAction =
  | { type: 'play_card'; instanceId: string }
  | { type: 'use_ultimate'; heroId: HeroId }
  | { type: 'reposition'; slotA: number; slotB: number }
  | { type: 'end_turn' };

export type ScoreBreakdown = {
  victoryBonus: number;
  damageScore: number;
  survivalScore: number;
  tacticalScore: number;
  efficiencyScore: number;
  bonusObjectiveScore: number;
  totalScore: number;
};

export type PlayerProfileStats = {
  username: string;
  bestScore: number;
  wins: number;
  gamesPlayed: number;
  currentStreak: number;
  bestStreak: number;
  goldMedals: number;
  silverMedals: number;
  bronzeMedals: number;
  lastPlayedDate: string | null;
  lastWinDate: string | null;
};

export type DailyLeaderboardEntry = {
  rank: number;
  username: string;
  score: number;
  victory: boolean;
  turns: number;
  heroes: HeroId[];
  hpRemaining: number;
  medal: MedalTier;
};

export type CommunityRaidState = {
  dateKey: string;
  totalDamage: number;
  goalDamage: number;
  participants: number;
  userContribution: number;
  communityVictory: boolean;
};
