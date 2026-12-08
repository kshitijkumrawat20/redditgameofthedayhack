import { createRng, getDailySeed, getUtcDateKey, isValidUtcDateKey, shuffleWithRng } from '../seed';
import {
  BOSS_IDS,
  CARDS,
  DOOM_INTENTS,
  HEROES,
  HERO_IDS,
  MISSIONS,
  MISSION_IDS,
  RIFT_MODIFIERS,
  RIFT_MODIFIER_IDS,
  SYNERGIES,
  SYNERGY_IDS,
  ULTIMATES,
} from './catalog';
import type {
  BattleState,
  BossIntent,
  BossIntentKey,
  CardDefinition,
  CardInstance,
  DailyEncounter,
  HeroBattleState,
  HeroId,
  HeroPosition,
  MedalTier,
  MissionId,
  PlayerAction,
  RiftModifierId,
  RunMode,
  ScoreBreakdown,
  SynergyDefinition,
} from './types';

export const MAX_SQUAD_SIZE = 3;
export const BASE_TURN_ENERGY = 3;
export const BASE_CARDS_DRAWN = 4;
export const MAX_HAND_SIZE = 6;
export const MAX_BATTLE_TURNS = 7;

export const SLOT_POSITIONS: readonly [HeroPosition, HeroPosition, HeroPosition] = [
  'frontline',
  'middle',
  'support',
];

const EPOCH_UTC_MS = Date.UTC(2026, 11, 6); // Day #1 = 2026-12-06

export function getDailyChallengeNumber(dateKey: string = getUtcDateKey()): number {
  const [y, m, d] = dateKey.split('-').map(Number);
  if (!y || !m || !d) return 1;
  const currentMs = Date.UTC(y, m - 1, d);
  const diffDays = Math.floor((currentMs - EPOCH_UTC_MS) / 86_400_000);
  return Math.max(1, diffDays + 1);
}

export function validateHeroSelection(
  heroIds: readonly unknown[]
): { valid: boolean; reason?: string; heroes?: HeroId[] } {
  if (heroIds.length !== MAX_SQUAD_SIZE) {
    return { valid: false, reason: `Select exactly ${MAX_SQUAD_SIZE} heroes.` };
  }
  const seen = new Set<HeroId>();
  const validated: HeroId[] = [];
  for (const id of heroIds) {
    if (typeof id !== 'string' || !HERO_IDS.includes(id as HeroId)) {
      return { valid: false, reason: `Unknown hero ID: ${String(id)}` };
    }
    const heroId = id as HeroId;
    if (seen.has(heroId)) {
      return { valid: false, reason: `Duplicate hero selected: ${heroId}` };
    }
    seen.add(heroId);
    validated.push(heroId);
  }
  return { valid: true, heroes: validated };
}

export function generateDailyEncounter(dateKey: string = getUtcDateKey()): DailyEncounter {
  const safeDate = isValidUtcDateKey(dateKey) ? dateKey : getUtcDateKey();
  const challengeNumber = getDailyChallengeNumber(safeDate);
  const seed = getDailySeed(safeDate);
  const rng = createRng(`${seed}:encounter`);

  const missionId: MissionId =
    MISSION_IDS[(challengeNumber - 1) % MISSION_IDS.length] ?? 'blitz_collapse';
  const mission = MISSIONS[missionId];

  const bossIndex = Math.floor(rng() * BOSS_IDS.length);
  const bossId = BOSS_IDS[bossIndex] ?? 'chrono_veyl';

  const shuffledRifts = shuffleWithRng(RIFT_MODIFIER_IDS, rng);
  const phaseRifts: readonly [RiftModifierId, RiftModifierId, RiftModifierId] = [
    shuffledRifts[0] ?? 'chrono_acceleration',
    shuffledRifts[1] ?? 'volatile_feedback',
    shuffledRifts[2] ?? 'singularity_surge',
  ];

  const featuredHeroOrder = shuffleWithRng(HERO_IDS, rng);

  return {
    dateKey: safeDate,
    challengeNumber,
    seed,
    missionId,
    bossId,
    bossMaxHp: mission.bossHp,
    maxTurns: mission.maxTurns,
    phaseRifts,
    featuredHeroOrder,
  };
}

function nextDeterministicRng(state: BattleState, salt: string): () => number {
  state.rngCounter += 1;
  return createRng(`${state.seed}:${salt}:${state.rngCounter}`);
}

function getHeroState(state: BattleState, heroId: HeroId): HeroBattleState | undefined {
  return state.heroes.find((h) => h.id === heroId);
}

function isHeroAlive(state: BattleState, heroId: HeroId): boolean {
  return state.heroes.some((h) => h.id === heroId && h.alive);
}

function getLivingHeroes(state: BattleState): HeroBattleState[] {
  return state.heroes.filter((h) => h.alive);
}

function getLowestHpHero(state: BattleState): HeroBattleState | undefined {
  const living = getLivingHeroes(state);
  if (living.length === 0) return undefined;
  return living.reduce((lowest, curr) => (curr.hp < lowest.hp ? curr : lowest), living[0]!);
}

function getHighestHpHero(state: BattleState): HeroBattleState | undefined {
  const living = getLivingHeroes(state);
  if (living.length === 0) return undefined;
  return living.reduce((highest, curr) => (curr.hp > highest.hp ? curr : highest), living[0]!);
}

function rollBossIntent(state: BattleState): BossIntent {
  const mission = MISSIONS[state.missionId];
  let key: BossIntentKey;

  if (state.turn === 1) {
    key = mission.openingIntentKey;
  } else {
    const rng = nextDeterministicRng(state, `doom:t${state.turn}:p${state.bossPhase}`);
    if (state.bossPhase === 1) {
      const phase1Cycle: BossIntentKey[] = ['arcane_barrier', 'doom_wrath', 'mystic_barrage'];
      const slot = (state.turn - 1 + Math.floor(rng() * 2)) % phase1Cycle.length;
      key = phase1Cycle[slot] ?? 'doom_wrath';
    } else if (state.bossPhase === 2) {
      const phase2Cycle: BossIntentKey[] = [
        'power_suppression',
        'dooms_judgment',
        'reality_fracture',
        'mystic_barrage',
      ];
      const slot = (state.turn + Math.floor(rng() * 2)) % phase2Cycle.length;
      key = phase2Cycle[slot] ?? 'dooms_judgment';
    } else {
      // Phase 3: God Emperor alternates Battleworld Collapse & Judgment/Barrier
      const phase3Cycle: BossIntentKey[] = [
        'battleworld_collapse',
        'dooms_judgment',
        'battleworld_collapse',
        'arcane_barrier',
      ];
      key = phase3Cycle[state.turn % phase3Cycle.length] ?? 'battleworld_collapse';
    }

    if (state.vipSlotIndex !== null && rng() < 0.45 && key === 'mystic_barrage') {
      key = 'doom_wrath';
    }
  }

  const baseIntent = DOOM_INTENTS[key];
  const phaseBonus = state.bossPhase === 1 ? 0 : state.bossPhase === 2 ? 2 : 3;
  return {
    ...baseIntent,
    damage: Math.max(0, baseIntent.damage + phaseBonus + state.bossIntentDamageBonus),
  };
}

function buildInitialDeck(seed: string, heroIds: readonly HeroId[]): CardInstance[] {
  const cards: CardInstance[] = [];
  for (const heroId of heroIds) {
    const hero = HEROES[heroId];
    // 2 copies of core signature card + 1 copy of each secondary ability = 4 cards/hero (12-card tight deck)
    const deckIds = [hero.cardIds[0], hero.cardIds[0], hero.cardIds[1], hero.cardIds[2]];
    deckIds.forEach((cardId, idx) => {
      cards.push({
        instanceId: `${heroId}_${cardId}_${idx}`,
        cardId,
        heroId,
      });
    });
  }
  const rng = createRng(`${seed}:deck:${heroIds.join(',')}`);
  return shuffleWithRng(cards, rng);
}

function drawCards(state: BattleState, count: number): void {
  for (let i = 0; i < count; i++) {
    if (state.hand.length >= MAX_HAND_SIZE) break;
    let guard = 0;
    while (guard < 24) {
      guard += 1;
      if (state.drawPile.length === 0) {
        if (state.discardPile.length === 0) return;
        const rng = nextDeterministicRng(state, `reshuffle:t${state.turn}`);
        state.drawPile = shuffleWithRng(state.discardPile, rng);
        state.discardPile = [];
      }
      const nextCard = state.drawPile.shift();
      if (!nextCard) return;
      if (isHeroAlive(state, nextCard.heroId)) {
        state.hand.push(nextCard);
        break;
      }
      state.discardPile.push(nextCard);
    }
  }
}

export function getEffectiveCardCost(state: BattleState, card: CardDefinition): number {
  let cost = card.cost;
  const hero = getHeroState(state, card.heroId);
  if (hero && hero.suppressedTurns > 0) {
    cost += 1;
  }
  if (state.chaosBlessingActive && cost > 0) {
    cost = Math.max(0, cost - 1);
  }
  if (state.activeRift === 'chrono_acceleration' && state.cardsPlayedThisTurn === 0 && cost > 0) {
    cost = Math.max(0, cost - 1);
  }
  return cost;
}

export function getDimensionalStability(state: BattleState): number {
  const remaining = Math.max(0, state.maxTurns - state.turn + 1);
  return Math.max(0, Math.min(100, Math.round((remaining / state.maxTurns) * 100)));
}

export function findReadySynergyForHero(
  state: BattleState,
  candidateHeroId: HeroId
): SynergyDefinition | null {
  for (const synId of SYNERGY_IDS) {
    if (state.synergiesTriggeredThisTurn.includes(synId)) continue;
    const syn = SYNERGIES[synId];
    const [a, b] = syn.heroes;
    if (a === candidateHeroId && state.heroesPlayedThisTurn.includes(b)) {
      return syn;
    }
    if (b === candidateHeroId && state.heroesPlayedThisTurn.includes(a)) {
      return syn;
    }
  }
  return null;
}

function getBossDebuffCount(state: BattleState): number {
  let count = 0;
  if (state.bossStatuses.burn > 0) count += 1;
  if (state.bossStatuses.corrosion > 0) count += 1;
  if (state.bossStatuses.vulnerable > 0) count += 1;
  if (state.bossStatuses.weak > 0) count += 1;
  return count;
}

function canInterruptCurrentIntent(state: BattleState, card: CardDefinition): boolean {
  if (!card.interruptIfChargeOrSuppression) return false;
  return (
    state.bossIntent.counterable ||
    state.bossIntent.kind === 'charged_annihilation' ||
    state.bossIntent.kind === 'shield_slam' ||
    state.bossIntent.kind === 'suppression_hex' ||
    state.bossIntent.kind === 'reality_shift'
  );
}

export type CardPrediction = {
  predictedPerHitDamage: number;
  predictedTotalDamage: number;
  predictedBlock: number;
  predictedHeal: number;
  predictedEnergyGain: number;
  willInterrupt: boolean;
  isBoosted: boolean;
};

export function predictCardOutput(state: BattleState, card: CardDefinition): CardPrediction {
  const hero = getHeroState(state, card.heroId);
  const hits = card.hits ?? 1;
  let perHit = card.damage ?? 0;
  let isBoosted = false;

  if (perHit > 0) {
    if (card.scaleWithRage && hero) {
      const missingBonus = Math.floor((hero.maxHp - hero.hp) / 4);
      const rageBonus = hero.rage + missingBonus;
      if (rageBonus > 0) isBoosted = true;
      perHit += rageBonus;
    }
    if (
      card.bonusIfVulnOrShield &&
      (state.bossStatuses.vulnerable > 0 || state.bossShield > 0)
    ) {
      perHit += card.bonusIfVulnOrShield;
      isBoosted = true;
    }
    if (card.consumeOverchargeBonus && state.overcharge > 0) {
      perHit += card.consumeOverchargeBonus;
      isBoosted = true;
    } else if (state.overcharge > 0 && isHeroAlive(state, 'volt9') && card.kind === 'attack') {
      perHit += 5;
      isBoosted = true;
    }
    if (state.coordinatedBoost > 0 && card.damage) {
      perHit += state.coordinatedBoost;
      isBoosted = true;
    }
    if (state.chaosBlessingActive && card.kind === 'attack') {
      perHit += 4;
      isBoosted = true;
    }
    if (card.heroId === 'kestrel' && state.cardsPlayedThisTurn >= 1) {
      perHit += 4;
      isBoosted = true;
    }
    if (hero && hero.position === 'middle') {
      perHit += 2;
      isBoosted = true;
    }
    if (card.heroId === 'riftblade' && getBossDebuffCount(state) >= 2) {
      perHit += 5;
      isBoosted = true;
    }
    if (state.activeRift === 'volatile_feedback' && card.kind === 'attack') {
      perHit += 2;
      isBoosted = true;
    }
    if (state.activeRift === 'gravity_anchor' && card.cost >= 2) {
      perHit += 4;
      isBoosted = true;
    }
    if (canInterruptCurrentIntent(state, card)) {
      perHit += 4;
      isBoosted = true;
    }
    if (state.bossStatuses.vulnerable > 0) {
      perHit = Math.round(perHit * 1.3);
      isBoosted = true;
    }
  }

  let block = card.block ?? 0;
  if (
    card.bonusIfHeavyIntent &&
    (state.bossIntent.kind === 'sweeping_aoe' ||
      state.bossIntent.kind === 'charged_annihilation' ||
      state.bossIntent.damage >= 14)
  ) {
    block += card.bonusIfHeavyIntent;
    isBoosted = true;
  }
  if (
    hero &&
    hero.position === 'support' &&
    (card.kind === 'defense' || card.kind === 'support' || card.kind === 'control') &&
    block > 0
  ) {
    block += 2;
  }
  if (
    state.activeRift === 'aether_resonance' &&
    (card.kind === 'support' || card.kind === 'control') &&
    block > 0
  ) {
    block += 2;
  }

  let heal = card.heal ?? card.healAll ?? 0;
  if (hero && hero.position === 'support' && heal > 0) {
    heal += 2;
  }

  let energyGain = card.energyGain ?? 0;
  if (
    card.energyIfUnshieldedOrBackline &&
    (state.bossShield === 0 || (hero && hero.position !== 'frontline'))
  ) {
    energyGain += card.energyIfUnshieldedOrBackline;
  }

  return {
    predictedPerHitDamage: perHit,
    predictedTotalDamage: perHit * hits,
    predictedBlock: block,
    predictedHeal: heal,
    predictedEnergyGain: energyGain,
    willInterrupt: canInterruptCurrentIntent(state, card),
    isBoosted,
  };
}

function addUltCharge(state: BattleState, heroId: HeroId, amount: number): void {
  const hero = getHeroState(state, heroId);
  if (!hero || !hero.alive || amount <= 0) return;
  hero.ultCharge = Math.min(100, hero.ultCharge + amount);
}

function applyTurnStartRiftsAndPassives(state: BattleState): void {
  if (state.activeRift === 'gravity_anchor') {
    state.squadBlock += 3;
    state.log.push({
      turn: state.turn,
      actor: 'rift',
      text: 'Latverian Gravity grants Squad +3 Block.',
    });
  }
  if (state.activeRift === 'entropy_veil') {
    state.bossShield += 4;
    state.log.push({
      turn: state.turn,
      actor: 'rift',
      text: 'Doomsday Aegis shields Doctor Doom for +4.',
    });
  }
  if (state.turn === 1) {
    const frontline = state.heroes[0];
    if (frontline && frontline.alive && frontline.id === 'solaris') {
      state.squadBlock += 4;
      state.log.push({
        turn: 1,
        actor: 'player',
        text: 'Frontline Captain America grants +4 opening Squad Block!',
      });
    }
  }
}

export function createBattleState(
  dateKey: string,
  heroIds: readonly HeroId[],
  mode: RunMode = 'ranked',
  missionOverride?: MissionId
): BattleState {
  const validation = validateHeroSelection(heroIds);
  if (!validation.valid || !validation.heroes) {
    throw new Error(validation.reason ?? 'Invalid hero selection');
  }
  const encounter = generateDailyEncounter(dateKey);
  const mission = MISSIONS[missionOverride ?? encounter.missionId];
  const heroes: HeroBattleState[] = validation.heroes.map((id, idx) => {
    const maxHp = HEROES[id].maxHp;
    const startingHp = Math.max(1, Math.round(maxHp * mission.startingHpRatio));
    const position: HeroPosition = SLOT_POSITIONS[idx] ?? 'support';
    const initialRage = id === 'marrow' && mission.startingHpRatio < 1 ? 3 : 0;
    const initialUlt = mission.synergyMultiplier >= 1.4 ? 15 : 0;
    return {
      id,
      position,
      hp: startingHp,
      maxHp,
      alive: true,
      ultCharge: initialUlt,
      rage: initialRage,
      suppressedTurns: 0,
      ultUsedCount: 0,
    };
  });

  const state: BattleState = {
    dateKey: encounter.dateKey,
    challengeNumber: encounter.challengeNumber,
    seed: encounter.seed,
    mode,
    missionId: mission.id,
    vipSlotIndex: mission.vipSlotIndex,
    synergyMultiplier: mission.synergyMultiplier,
    bossIntentDamageBonus: mission.bossIntentDamageBonus,
    turn: 1,
    maxTurns: mission.maxTurns,
    status: 'active',
    defeatReason: null,
    energy: mission.baseEnergy + mission.turn1BonusEnergy,
    maxEnergy: mission.baseEnergy,
    squadBlock: mission.startingBlock,
    parryPercent: 0,
    parryCounterDamage: 0,
    reflectBossPercent: 0,
    tauntHeroId: null,
    overcharge: 0,
    coordinatedBoost: 0,
    chaosBlessingActive: false,
    repositionUsedThisTurn: false,
    cardsPlayedThisTurn: 0,
    totalCardsPlayed: 0,
    heroesPlayedThisTurn: [],
    synergiesTriggeredThisTurn: [],
    synergiesTriggered: 0,
    synergyNamesUsed: [],
    lastTriggeredSynergy: null,
    lastUltimateHeroId: null,
    ultimatesUsed: 0,
    ultimatesThisTurn: 0,
    damageDealtTotal: 0,
    damageDealtThisTurn: 0,
    countersTriggered: 0,
    countersThisTurn: 0,
    combosTriggered: 0,
    heroKodThisTurn: false,
    turnHistory: [],
    heroes,
    bossId: encounter.bossId,
    bossHp: mission.bossHp,
    bossMaxHp: mission.bossHp,
    bossShield: mission.bossOpeningShield,
    bossPhase: 1,
    bossStatuses: {
      burn: 0,
      corrosion: 0,
      vulnerable: 0,
      weak: 0,
    },
    bossIntent: DOOM_INTENTS[mission.openingIntentKey],
    bossIntentInterrupted: false,
    bossDamageReductionPercent: 0,
    suppressedHeroId: null,
    phaseRifts: encounter.phaseRifts,
    activeRift: encounter.phaseRifts[0],
    drawPile: buildInitialDeck(encounter.seed, validation.heroes),
    hand: [],
    discardPile: [],
    rngCounter: 0,
    log: [
      {
        turn: 1,
        actor: 'system',
        text: `Battle #${encounter.challengeNumber}: ${mission.title} (${mission.maxTurns} turns).`,
      },
      {
        turn: 1,
        actor: 'rift',
        text: `Phase 1 (Armored Conqueror): ${RIFT_MODIFIERS[encounter.phaseRifts[0]].name}.`,
      },
    ],
  };

  state.bossIntent = rollBossIntent(state);
  applyTurnStartRiftsAndPassives(state);
  drawCards(state, BASE_CARDS_DRAWN);
  return state;
}

function recordTurnOutcome(state: BattleState, isVictoryTurn = false): void {
  const emoji = isVictoryTurn
    ? '🏆'
    : state.heroKodThisTurn
      ? '💀'
      : state.ultimatesThisTurn > 0
        ? '🌟'
        : state.synergiesTriggeredThisTurn.length > 0 && state.countersThisTurn > 0
          ? '⚡🛡️'
          : state.synergiesTriggeredThisTurn.length > 0
            ? '⚡'
            : state.countersThisTurn > 0
              ? '🛡️'
              : state.damageDealtThisTurn >= 20
                ? '💥'
                : '⚔️';

  state.turnHistory.push({
    turn: state.turn,
    damageDealt: state.damageDealtThisTurn,
    synergiesTriggered: state.synergiesTriggeredThisTurn.length,
    countersTriggered: state.countersThisTurn,
    ultimatesTriggered: state.ultimatesThisTurn,
    heroKod: state.heroKodThisTurn,
    emoji,
  });
}

function applyDamageToBoss(
  state: BattleState,
  rawDamage: number,
  pierceShield: boolean,
  sourceLabel: string,
  alreadyVulnerableScaled = false
): number {
  if (rawDamage <= 0 || state.status !== 'active') return 0;

  let dmg = rawDamage;
  if (!alreadyVulnerableScaled && state.bossStatuses.vulnerable > 0) {
    dmg = Math.round(dmg * 1.3);
  }

  let shieldBrokenThisHit = false;
  let hpDamage = dmg;

  if (!pierceShield && state.bossShield > 0) {
    const absorbed = Math.min(state.bossShield, dmg);
    state.bossShield -= absorbed;
    hpDamage = dmg - absorbed;
    if (state.bossShield === 0 && absorbed > 0) {
      shieldBrokenThisHit = true;
    }
  }

  const actualHpDamage = Math.min(state.bossHp, hpDamage);
  state.bossHp -= actualHpDamage;
  state.damageDealtTotal += actualHpDamage;
  state.damageDealtThisTurn += actualHpDamage;

  if (shieldBrokenThisHit && state.activeRift === 'entropy_veil') {
    state.bossDamageReductionPercent = Math.min(75, state.bossDamageReductionPercent + 25);
    state.log.push({
      turn: state.turn,
      actor: 'rift',
      text: 'Doomsday Aegis shattered! Doctor Doom DMG cut by 25%!',
    });
  }

  state.log.push({
    turn: state.turn,
    actor: 'player',
    text: `${sourceLabel} hits Doctor Doom for ${actualHpDamage} DMG${hpDamage < dmg ? ` (${dmg - hpDamage} blocked)` : ''}.`,
  });

  checkBossPhaseAndVictory(state);
  return actualHpDamage;
}

function checkBossPhaseAndVictory(state: BattleState): void {
  if (state.bossHp <= 0) {
    state.bossHp = 0;
    state.status = 'victory';
    recordTurnOutcome(state, true);
    state.log.push({
      turn: state.turn,
      actor: 'system',
      text: `Doctor Doom defeated on Turn ${state.turn}! Battleworld is saved!`,
    });
    return;
  }

  const hpRatio = state.bossHp / state.bossMaxHp;
  if (state.bossPhase === 1 && hpRatio <= 0.667) {
    state.bossPhase = 2;
    state.activeRift = state.phaseRifts[1];
    state.bossShield += 5;
    state.log.push({
      turn: state.turn,
      actor: 'rift',
      text: `PHASE 2: MASTER OF SORCERY! Rift -> ${RIFT_MODIFIERS[state.activeRift].name} (+5 Doom Shield).`,
    });
  }
  if (state.bossPhase === 2 && hpRatio <= 0.334) {
    state.bossPhase = 3;
    state.activeRift = state.phaseRifts[2];
    state.bossShield += 6;
    state.log.push({
      turn: state.turn,
      actor: 'rift',
      text: `PHASE 3: GOD EMPEROR DOOM! Rift -> ${RIFT_MODIFIERS[state.activeRift].name} (+6 Doom Shield).`,
    });
  }
}

function gainSquadBlock(state: BattleState, amount: number, source: string): void {
  if (amount <= 0) return;
  state.squadBlock += amount;
  state.log.push({
    turn: state.turn,
    actor: 'player',
    text: `${source} grants +${amount} Squad Block.`,
  });

  if (state.activeRift === 'volatile_feedback' && state.status === 'active') {
    applyDamageToBoss(state, 2, false, 'Gamma Storms Thorns');
  }
}

function resolveHeroSynergy(state: BattleState, syn: SynergyDefinition): void {
  state.synergiesTriggeredThisTurn.push(syn.id);
  state.synergiesTriggered += 1;
  state.synergyNamesUsed.push(syn.name);
  state.lastTriggeredSynergy = syn;

  const mult = state.synergyMultiplier;
  const scaledDmg = Math.round(syn.bonusDamage * mult);

  state.log.push({
    turn: state.turn,
    actor: 'synergy',
    text: `TEAM-UP! ${syn.name} (${syn.tag}) unleashed!`,
  });

  const ultBoost = syn.ultBoostBoth ?? 10;
  addUltCharge(state, syn.heroes[0], ultBoost);
  addUltCharge(state, syn.heroes[1], ultBoost);

  if (syn.stripBossShield && state.bossShield > 0) {
    const stripped = Math.min(state.bossShield, Math.round(syn.stripBossShield * mult));
    state.bossShield -= stripped;
  }

  if (scaledDmg > 0 && state.status === 'active') {
    applyDamageToBoss(state, scaledDmg, Boolean(syn.pierceShield), syn.name);
  }

  if (syn.bonusBlock && state.status === 'active') {
    gainSquadBlock(state, Math.round(syn.bonusBlock * mult), syn.name);
  }

  if (syn.healLowest && state.status === 'active') {
    const lowest = getLowestHpHero(state);
    if (lowest) {
      const healAmt = Math.min(lowest.maxHp - lowest.hp, Math.round(syn.healLowest * mult));
      lowest.hp += healAmt;
    }
  }

  if (syn.applyVulnerable) state.bossStatuses.vulnerable += syn.applyVulnerable;
  if (syn.applyWeak) state.bossStatuses.weak += syn.applyWeak;
  if (syn.applyBurn) state.bossStatuses.burn += syn.applyBurn;
  if (syn.energyRefund) state.energy += syn.energyRefund;
  if (syn.drawCards && state.status === 'active') drawCards(state, syn.drawCards);
}

export function repositionHero(
  state: BattleState,
  slotA: number,
  slotB: number
): { ok: boolean; error?: string } {
  if (state.status !== 'active') {
    return { ok: false, error: 'Battle is already finished.' };
  }
  if (state.repositionUsedThisTurn) {
    return { ok: false, error: 'Already swapped formation once this turn.' };
  }
  if (
    slotA < 0 ||
    slotA >= state.heroes.length ||
    slotB < 0 ||
    slotB >= state.heroes.length ||
    slotA === slotB
  ) {
    return { ok: false, error: 'Invalid formation slots.' };
  }

  const first = state.heroes[slotA]!;
  const second = state.heroes[slotB]!;
  state.heroes[slotA] = { ...second, position: SLOT_POSITIONS[slotA]! };
  state.heroes[slotB] = { ...first, position: SLOT_POSITIONS[slotB]! };
  state.repositionUsedThisTurn = true;
  state.squadBlock += 2;
  state.log.push({
    turn: state.turn,
    actor: 'player',
    text: `Formation Swap: ${HEROES[second.id].codename} -> ${SLOT_POSITIONS[slotA]!.toUpperCase()}, ${HEROES[first.id].codename} -> ${SLOT_POSITIONS[slotB]!.toUpperCase()} (+2 Block).`,
  });
  return { ok: true };
}

export function useUltimate(
  state: BattleState,
  heroId: HeroId
): { ok: boolean; error?: string } {
  if (state.status !== 'active') {
    return { ok: false, error: 'Battle is already finished.' };
  }
  const hero = getHeroState(state, heroId);
  if (!hero || !hero.alive) {
    return { ok: false, error: `${HEROES[heroId].codename} is not active.` };
  }
  if (hero.ultCharge < 100) {
    return { ok: false, error: `${HEROES[heroId].codename} Ultimate is at ${hero.ultCharge}%.` };
  }

  const ult = ULTIMATES[heroId];
  hero.ultCharge = 0;
  hero.ultUsedCount += 1;
  hero.suppressedTurns = 0;
  state.ultimatesUsed += 1;
  state.ultimatesThisTurn += 1;
  state.lastUltimateHeroId = heroId;
  state.lastTriggeredSynergy = null;

  state.log.push({
    turn: state.turn,
    actor: 'ultimate',
    text: `ULTIMATE! ${HEROES[heroId].codename} unleashes ${ult.name}!`,
  });

  if (ult.stripAllShield && state.bossShield > 0) {
    state.log.push({
      turn: state.turn,
      actor: 'ultimate',
      text: `${ult.name} shatters ${state.bossShield} Doom Shield!`,
    });
    state.bossShield = 0;
  }

  if (ult.interruptsBoss && !state.bossIntentInterrupted) {
    state.bossIntentInterrupted = true;
    state.bossDamageReductionPercent = Math.min(75, state.bossDamageReductionPercent + 45);
    state.countersTriggered += 1;
    state.countersThisTurn += 1;
    state.log.push({
      turn: state.turn,
      actor: 'ultimate',
      text: `${ult.name} INTERRUPTS ${state.bossIntent.name} (-45% Doom DMG)!`,
    });
  }

  if (ult.parryPercent) {
    state.parryPercent = Math.min(80, state.parryPercent + ult.parryPercent);
  }

  if (ult.damage && ult.damage > 0 && state.status === 'active') {
    let totalPerHit = ult.damage;
    if (ult.rageDoubleScale) {
      totalPerHit += hero.rage * 2 + Math.floor((hero.maxHp - hero.hp) / 3);
    }
    const hits = ult.hits ?? 1;
    for (let i = 0; i < hits; i++) {
      if (state.status !== 'active') break;
      applyDamageToBoss(state, totalPerHit, Boolean(ult.pierceShield), ult.name);
    }
  }

  if (ult.teamStrikeEach && state.status === 'active') {
    for (const h of getLivingHeroes(state)) {
      if (state.status !== 'active') break;
      applyDamageToBoss(state, ult.teamStrikeEach, false, `${HEROES[h.id].codename} (${ult.name})`);
    }
  }

  if (ult.block && state.status === 'active') {
    gainSquadBlock(state, ult.block, ult.name);
  }

  if (ult.healLowest) {
    const low = getLowestHpHero(state);
    if (low) {
      low.hp = Math.min(low.maxHp, low.hp + ult.healLowest);
    }
  }

  if (ult.healAll) {
    for (const h of getLivingHeroes(state)) {
      h.hp = Math.min(h.maxHp, h.hp + ult.healAll);
    }
  }

  if (ult.vulnerable) state.bossStatuses.vulnerable += ult.vulnerable;
  if (ult.weak) state.bossStatuses.weak += ult.weak;
  if (ult.energyGain) state.energy += ult.energyGain;

  return { ok: true };
}

export function playCard(state: BattleState, instanceId: string): { ok: boolean; error?: string } {
  if (state.status !== 'active') {
    return { ok: false, error: 'Battle is already finished.' };
  }
  const handIndex = state.hand.findIndex((c) => c.instanceId === instanceId);
  if (handIndex === -1) {
    return { ok: false, error: 'Card is not in hand.' };
  }
  const instance = state.hand[handIndex]!;
  const card = CARDS[instance.cardId];
  if (!card) {
    return { ok: false, error: 'Invalid card definition.' };
  }
  const actorHero = getHeroState(state, card.heroId);
  if (!actorHero || !actorHero.alive) {
    return { ok: false, error: `${HEROES[card.heroId].codename} is KO'd.` };
  }

  const effectiveCost = getEffectiveCardCost(state, card);
  if (state.energy < effectiveCost) {
    return { ok: false, error: 'Not enough Energy.' };
  }

  state.lastTriggeredSynergy = null;
  state.lastUltimateHeroId = null;
  state.energy -= effectiveCost;
  state.hand.splice(handIndex, 1);
  state.discardPile.push(instance);

  // Clear Power Suppression penalty once this hero acts
  if (actorHero.suppressedTurns > 0) {
    actorHero.suppressedTurns = 0;
  }

  const priorCardsThisTurn = state.cardsPlayedThisTurn;
  state.cardsPlayedThisTurn += 1;
  state.totalCardsPlayed += 1;

  // Check if playing this hero triggers an active Team-Up Synergy!
  const readySynergy = findReadySynergyForHero(state, card.heroId);
  if (!state.heroesPlayedThisTurn.includes(card.heroId)) {
    state.heroesPlayedThisTurn.push(card.heroId);
  }

  // Charge Ultimate Meter for acting hero (+16 base, +4 in Middle, +card bonus)
  const middleUltBonus = actorHero.position === 'middle' ? 4 : 0;
  addUltCharge(state, card.heroId, 16 + middleUltBonus + Math.min(10, card.ultGainBonus ?? 0));

  const prediction = predictCardOutput(state, card);

  // Consume one-shot buffs that applied to this card
  if (card.consumeOverchargeBonus && state.overcharge > 0) {
    state.overcharge = 0;
  } else if (state.overcharge > 0 && isHeroAlive(state, 'volt9') && card.kind === 'attack') {
    state.overcharge = 0;
  }
  if (state.coordinatedBoost > 0 && card.damage) {
    state.coordinatedBoost = 0;
  }
  if (state.chaosBlessingActive && (card.cost > 0 || card.kind === 'attack')) {
    state.chaosBlessingActive = false;
  }

  if (isHeroAlive(state, 'kestrel') && priorCardsThisTurn >= 1) {
    state.combosTriggered += 1;
    const stripped = Math.min(state.bossShield, 2);
    state.bossShield -= stripped;
  }

  // Interrupt check before Boss hit resolves
  if (prediction.willInterrupt) {
    state.bossDamageReductionPercent = Math.min(75, state.bossDamageReductionPercent + 40);
    state.bossIntentInterrupted = true;
    state.countersTriggered += 1;
    state.countersThisTurn += 1;
    addUltCharge(state, card.heroId, 15);
    if (card.id === 'vesper_siphon') {
      for (const h of state.heroes) h.suppressedTurns = 0;
      state.suppressedHeroId = null;
    }
    state.log.push({
      turn: state.turn,
      actor: 'player',
      text: `COUNTER! ${card.name} disrupts ${state.bossIntent.name} (-40% Doom DMG)!`,
    });
  }

  if (prediction.predictedTotalDamage > 0 && state.status === 'active') {
    const hits = card.hits ?? 1;
    for (let h = 0; h < hits; h++) {
      if (state.status !== 'active') break;
      applyDamageToBoss(
        state,
        prediction.predictedPerHitDamage,
        Boolean(card.pierceShield),
        card.name,
        true
      );
    }
  }

  if (prediction.predictedBlock > 0 && state.status === 'active') {
    gainSquadBlock(state, prediction.predictedBlock, card.name);
  }

  if (card.tauntProtect) {
    state.tauntHeroId = card.heroId;
    state.log.push({
      turn: state.turn,
      actor: 'player',
      text: `${HEROES[card.heroId].codename} intercepts Doom's next single-target strike!`,
    });
  }

  if (card.reflectPercent && card.reflectPercent > 0) {
    state.reflectBossPercent = Math.min(100, state.reflectBossPercent + card.reflectPercent);
  }

  if (card.parryPercent && card.parryPercent > 0) {
    state.parryPercent = Math.min(80, state.parryPercent + card.parryPercent);
    if (card.counterDamage) {
      state.parryCounterDamage += card.counterDamage;
    }
    if (state.bossIntent.damage > 0 && !prediction.willInterrupt) {
      state.countersTriggered += 1;
      state.countersThisTurn += 1;
      addUltCharge(state, card.heroId, 12);
    }
  }

  if (card.rageGain && card.rageGain > 0) {
    actorHero.rage = Math.min(14, actorHero.rage + card.rageGain);
  }

  if (prediction.predictedHeal > 0) {
    const healAmt = prediction.predictedHeal;
    if (card.healAll && card.healAll > 0) {
      for (const hero of getLivingHeroes(state)) {
        hero.hp = Math.min(hero.maxHp, hero.hp + healAmt);
      }
    } else {
      const target = card.heroId === 'marrow' ? actorHero : getLowestHpHero(state);
      if (target) {
        const gained = Math.min(target.maxHp - target.hp, healAmt);
        target.hp += gained;
      }
    }
  }

  if (prediction.predictedEnergyGain > 0) {
    state.energy += prediction.predictedEnergyGain;
  }

  if (card.coordinatedBoost && card.coordinatedBoost > 0) {
    state.coordinatedBoost += card.coordinatedBoost;
    for (const h of getLivingHeroes(state)) {
      addUltCharge(state, h.id, 15);
    }
  }

  if (card.realityWarp) {
    state.chaosBlessingActive = true;
    // Shift rift clockwise to another helpful rule
    const currIdx = RIFT_MODIFIER_IDS.indexOf(state.activeRift);
    state.activeRift = RIFT_MODIFIER_IDS[(currIdx + 1) % RIFT_MODIFIER_IDS.length] ?? state.activeRift;
    state.log.push({
      turn: state.turn,
      actor: 'rift',
      text: `Reality Warp rewrites Rift -> ${RIFT_MODIFIERS[state.activeRift].name} (+4 Attack & -1 Cost)!`,
    });
  }

  if (card.draw && card.draw > 0 && state.status === 'active') {
    drawCards(state, card.draw);
  }

  let appliedDebuff = false;
  if (card.burn && card.burn > 0) {
    state.bossStatuses.burn += card.burn;
    appliedDebuff = true;
  }
  if (card.corrosion && card.corrosion > 0) {
    state.bossStatuses.corrosion += card.corrosion;
    appliedDebuff = true;
  }
  if (card.vulnerable && card.vulnerable > 0) {
    state.bossStatuses.vulnerable += card.vulnerable;
    appliedDebuff = true;
  }
  if (card.weak && card.weak > 0) {
    state.bossStatuses.weak += card.weak;
    appliedDebuff = true;
    if (state.bossIntent.damage > 0 && card.kind === 'control' && !prediction.willInterrupt) {
      state.countersTriggered += 1;
      state.countersThisTurn += 1;
    }
  }

  // Doctor Strange Passive: Eye of Agamotto
  if (
    isHeroAlive(state, 'vesper') &&
    (appliedDebuff || card.kind === 'control' || card.kind === 'defense') &&
    state.status === 'active'
  ) {
    const stripped = Math.min(state.bossShield, 3);
    state.bossShield -= stripped;
    gainSquadBlock(state, 3, 'Eye of Agamotto');
  }

  if (
    state.activeRift === 'singularity_surge' &&
    state.totalCardsPlayed % 3 === 0 &&
    state.status === 'active'
  ) {
    applyDamageToBoss(state, 8, false, 'Incursion Surge');
  }

  if (readySynergy && state.status === 'active') {
    resolveHeroSynergy(state, readySynergy);
  }

  return { ok: true };
}

export function endTurn(state: BattleState): { ok: boolean; error?: string } {
  if (state.status !== 'active') {
    return { ok: false, error: 'Battle is already finished.' };
  }

  // Iron Man Arc Reactor passive: unspent energy becomes Overcharge +3 Block
  if (isHeroAlive(state, 'volt9') && state.energy > 0) {
    state.overcharge = 1;
    state.squadBlock += 3;
    state.log.push({
      turn: state.turn,
      actor: 'player',
      text: 'Arc Reactor stores Overcharge (+5 next Attack DMG & +3 Block).',
    });
  }

  const resonanceBonus = state.activeRift === 'aether_resonance' ? 2 : 0;
  if (state.bossStatuses.burn > 0 && state.status === 'active') {
    const burnDmg = state.bossStatuses.burn + resonanceBonus;
    applyDamageToBoss(state, burnDmg, false, 'Burn');
    state.bossStatuses.burn = Math.max(0, state.bossStatuses.burn - 1);
  }
  if (state.bossStatuses.corrosion > 0 && state.status === 'active') {
    const corrDmg = state.bossStatuses.corrosion + resonanceBonus;
    applyDamageToBoss(state, corrDmg, true, 'Corrosion');
    state.bossStatuses.corrosion = Math.max(0, state.bossStatuses.corrosion - 1);
  }

  if (state.status !== 'active') {
    return { ok: true };
  }

  const intent = state.bossIntent;

  // Apply Shield Gain (reduced if interrupted or Corroded)
  let shieldGain = intent.shieldGain;
  if (state.bossIntentInterrupted && shieldGain > 0) {
    shieldGain = Math.floor(shieldGain * 0.4);
  }
  if (state.bossStatuses.corrosion > 0 && shieldGain > 0) {
    shieldGain = Math.max(0, Math.floor(shieldGain * 0.5));
  }
  if (shieldGain > 0) {
    state.bossShield += shieldGain;
    state.log.push({
      turn: state.turn,
      actor: 'boss',
      text: `Doctor Doom activates +${shieldGain} Arcane Shield.`,
    });
  }

  // Apply Suppression or Reality Fracture unless interrupted
  if (intent.suppressHero && !state.bossIntentInterrupted) {
    const targetHero = getHighestHpHero(state);
    if (targetHero) {
      targetHero.suppressedTurns = 1;
      state.suppressedHeroId = targetHero.id;
      state.log.push({
        turn: state.turn,
        actor: 'boss',
        text: `Power Suppression locks ${HEROES[targetHero.id].codename} (+1 Energy cost next turn)!`,
      });
    }
  }
  if (intent.fractureRift && !state.bossIntentInterrupted) {
    const nextRiftIdx = (RIFT_MODIFIER_IDS.indexOf(state.activeRift) + 2) % RIFT_MODIFIER_IDS.length;
    state.activeRift = RIFT_MODIFIER_IDS[nextRiftIdx] ?? state.activeRift;
    state.log.push({
      turn: state.turn,
      actor: 'rift',
      text: `Reality Fracture mutates Battlefield -> ${RIFT_MODIFIERS[state.activeRift].name}!`,
    });
  }

  // Compute Incoming Boss Damage
  let incomingDmg = intent.damage;
  if (state.activeRift === 'chrono_acceleration') {
    incomingDmg += 2;
  }
  if (state.bossStatuses.weak > 0) {
    incomingDmg = Math.round(incomingDmg * 0.75);
  }
  const combinedReduction = Math.min(80, state.parryPercent + state.bossDamageReductionPercent);
  if (combinedReduction > 0) {
    incomingDmg = Math.round(incomingDmg * (1 - combinedReduction / 100));
  }

  let targets: HeroBattleState[] = [];
  if (intent.target === 'all_heroes') {
    targets = getLivingHeroes(state);
  } else if (intent.target === 'front_and_mid') {
    targets = state.heroes.slice(0, 2).filter((h) => h.alive);
    if (targets.length === 0) targets = getLivingHeroes(state).slice(0, 1);
  } else {
    // Single-target strike — Captain America Vibranium Guard Taunt intercepts!
    const tauntHero = state.tauntHeroId ? getHeroState(state, state.tauntHeroId) : undefined;
    if (tauntHero && tauntHero.alive) {
      targets = [tauntHero];
    } else if (intent.target === 'lowest_hp') {
      const t = getLowestHpHero(state);
      if (t) targets = [t];
    } else if (intent.target === 'highest_hp') {
      const t = getHighestHpHero(state);
      if (t) targets = [t];
    } else if (intent.target === 'support') {
      const sup = state.heroes[2];
      targets = sup && sup.alive ? [sup] : getLivingHeroes(state).slice(-1);
    } else {
      const front = getLivingHeroes(state)[0];
      if (front) targets = [front];
    }
  }

  let totalBlockedBySquad = 0;
  let totalIncomingPreBlock = 0;
  for (const target of targets) {
    const posMult = target.position === 'frontline' ? 0.8 : 1;
    const rawTargetDmg = Math.round(incomingDmg * posMult);
    totalIncomingPreBlock += rawTargetDmg;

    const blocked = Math.min(state.squadBlock, rawTargetDmg);
    state.squadBlock -= blocked;
    totalBlockedBySquad += blocked;
    if (blocked > 0) {
      addUltCharge(state, target.id, 12);
    }

    const netDamage = Math.max(0, rawTargetDmg - blocked);
    target.hp = Math.max(0, target.hp - netDamage);
    if (netDamage > 0) {
      addUltCharge(state, target.id, 12);
      if (target.id === 'marrow') {
        const rageGain = Math.max(1, Math.floor(netDamage / 3));
        target.rage = Math.min(14, target.rage + rageGain);
        addUltCharge(state, 'marrow', 6);
      }
    }

    if (target.hp === 0) {
      target.alive = false;
      state.heroKodThisTurn = true;
      state.log.push({
        turn: state.turn,
        actor: 'boss',
        text: `${intent.name} hits ${HEROES[target.id].codename} for ${netDamage} DMG — KO!`,
      });
    } else {
      state.log.push({
        turn: state.turn,
        actor: 'boss',
        text: `${intent.name} hits ${HEROES[target.id].codename} (${target.position.toUpperCase()}) for ${netDamage} DMG${blocked > 0 ? ` (${blocked} blocked)` : ''}.`,
      });
    }
  }

  if (totalBlockedBySquad > 0 && isHeroAlive(state, 'solaris') && state.status === 'active') {
    applyDamageToBoss(state, 5, false, 'First Avenger Shield Reflect');
  }
  if (state.reflectBossPercent > 0 && totalIncomingPreBlock > 0 && state.status === 'active') {
    const reflected = Math.max(4, Math.round((totalIncomingPreBlock * state.reflectBossPercent) / 100));
    applyDamageToBoss(state, reflected, true, 'Mirror Dimension Reflection');
  }
  if (state.parryCounterDamage > 0 && targets.length > 0 && state.status === 'active') {
    applyDamageToBoss(state, state.parryCounterDamage, false, 'Mystic Counter');
  }

  if (state.status !== 'active') {
    return { ok: true };
  }

  // VIP Extraction failure condition (Slot #1 falls)
  if (state.vipSlotIndex !== null) {
    const vip = state.heroes[state.vipSlotIndex];
    if (!vip || !vip.alive) {
      recordTurnOutcome(state, false);
      state.status = 'defeat';
      state.defeatReason = 'Frontline Beacon Anchor fell before extraction.';
      state.log.push({ turn: state.turn, actor: 'system', text: state.defeatReason });
      return { ok: true };
    }
  }

  if (getLivingHeroes(state).length === 0) {
    recordTurnOutcome(state, false);
    state.status = 'defeat';
    state.defeatReason = 'All Avengers fell in Battleworld.';
    state.log.push({ turn: state.turn, actor: 'system', text: state.defeatReason });
    return { ok: true };
  }

  if (state.turn >= state.maxTurns) {
    recordTurnOutcome(state, false);
    state.status = 'defeat';
    state.defeatReason = `Battleworld collapsed after ${state.maxTurns} turns.`;
    state.log.push({ turn: state.turn, actor: 'system', text: state.defeatReason });
    return { ok: true };
  }

  recordTurnOutcome(state, false);

  if (state.bossStatuses.vulnerable > 0) state.bossStatuses.vulnerable -= 1;
  if (state.bossStatuses.weak > 0) state.bossStatuses.weak -= 1;

  state.discardPile.push(...state.hand);
  state.hand = [];
  state.turn += 1;
  state.energy = state.maxEnergy;
  state.squadBlock = 0;
  state.parryPercent = 0;
  state.parryCounterDamage = 0;
  state.reflectBossPercent = 0;
  state.tauntHeroId = null;
  state.coordinatedBoost = 0;
  state.chaosBlessingActive = false;
  state.repositionUsedThisTurn = false;
  state.cardsPlayedThisTurn = 0;
  state.heroesPlayedThisTurn = [];
  state.synergiesTriggeredThisTurn = [];
  state.damageDealtThisTurn = 0;
  state.countersThisTurn = 0;
  state.ultimatesThisTurn = 0;
  state.heroKodThisTurn = false;
  state.bossIntentInterrupted = false;
  state.bossDamageReductionPercent = 0;
  state.suppressedHeroId = null;

  state.bossIntent = rollBossIntent(state);
  applyTurnStartRiftsAndPassives(state);
  drawCards(state, BASE_CARDS_DRAWN);

  return { ok: true };
}

export function isBonusObjectiveMet(state: BattleState): boolean {
  if (state.status !== 'victory') return false;
  const living = state.heroes.filter((h) => h.alive).length;
  const totalHp = state.heroes.reduce((s, h) => s + (h.alive ? h.hp : 0), 0);
  const totalMaxHp = state.heroes.reduce((s, h) => s + h.maxHp, 0);

  switch (state.missionId) {
    case 'blitz_collapse':
      return state.turn <= 4 || living === 3;
    case 'cataclysm_endure':
      return state.countersTriggered >= 2;
    case 'protect_vip':
      return living === 3;
    case 'low_power':
      return state.synergiesTriggered >= 1;
    case 'synergy_surge':
      return state.synergiesTriggered >= 2;
    case 'critical_recovery':
      return totalHp >= totalMaxHp * 0.55;
    case 'apex_conqueror':
      return getDimensionalStability(state) >= 35;
  }
}

export function computeMedalTier(state: BattleState, scoreBreakdown: ScoreBreakdown): MedalTier {
  if (state.status === 'victory') {
    if (isBonusObjectiveMet(state) || scoreBreakdown.totalScore >= 2450) return 'gold';
    return 'silver';
  }
  if (state.damageDealtTotal >= state.bossMaxHp * 0.5) return 'bronze';
  return 'none';
}

export function computeScoreBreakdown(state: BattleState): ScoreBreakdown {
  const isVictory = state.status === 'victory';
  const livingHeroes = state.heroes.filter((h) => h.alive).length;
  const totalRemainingHp = state.heroes.reduce((sum, h) => sum + (h.alive ? h.hp : 0), 0);

  const victoryBonus = isVictory ? 1000 : 0;
  const damageScore = state.damageDealtTotal * 5;
  const survivalScore = isVictory ? livingHeroes * 120 + totalRemainingHp * 8 : totalRemainingHp * 4;
  const tacticalScore =
    state.countersTriggered * 85 +
    state.combosTriggered * 45 +
    state.synergiesTriggered * 110 +
    state.ultimatesUsed * 90;
  const efficiencyScore = isVictory ? Math.max(0, (state.maxTurns - state.turn + 1) * 90) : 0;
  const bonusObjectiveScore = isBonusObjectiveMet(state) ? 250 : 0;

  const totalScore =
    victoryBonus +
    damageScore +
    survivalScore +
    tacticalScore +
    efficiencyScore +
    bonusObjectiveScore;

  return {
    victoryBonus,
    damageScore,
    survivalScore,
    tacticalScore,
    efficiencyScore,
    bonusObjectiveScore,
    totalScore,
  };
}

export function replayAndValidateRun(
  dateKey: string,
  heroIds: readonly unknown[],
  actions: readonly PlayerAction[],
  mode: RunMode = 'ranked',
  missionOverride?: MissionId
):
  | { valid: true; state: BattleState; scoreBreakdown: ScoreBreakdown }
  | { valid: false; reason: string } {
  if (!isValidUtcDateKey(dateKey)) {
    return { valid: false, reason: 'Invalid UTC date key.' };
  }
  const heroValidation = validateHeroSelection(heroIds);
  if (!heroValidation.valid || !heroValidation.heroes) {
    return { valid: false, reason: heroValidation.reason ?? 'Invalid heroes.' };
  }
  if (!Array.isArray(actions) || actions.length === 0 || actions.length > 220) {
    return { valid: false, reason: 'Action sequence is empty or exceeds bounds.' };
  }

  const state = createBattleState(dateKey, heroValidation.heroes, mode, missionOverride);

  for (let i = 0; i < actions.length; i++) {
    const action = actions[i];
    if (!action || typeof action !== 'object') {
      return { valid: false, reason: `Invalid action at index ${i}.` };
    }
    if (state.status !== 'active') {
      return { valid: false, reason: `Extra action after battle ended at index ${i}.` };
    }
    if (action.type === 'play_card') {
      if (typeof action.instanceId !== 'string') {
        return { valid: false, reason: `Missing card instanceId at index ${i}.` };
      }
      const res = playCard(state, action.instanceId);
      if (!res.ok) {
        return { valid: false, reason: `Action ${i} failed: ${res.error}` };
      }
    } else if (action.type === 'use_ultimate') {
      if (typeof action.heroId !== 'string' || !HERO_IDS.includes(action.heroId)) {
        return { valid: false, reason: `Invalid ultimate heroId at index ${i}.` };
      }
      const res = useUltimate(state, action.heroId);
      if (!res.ok) {
        return { valid: false, reason: `Action ${i} failed: ${res.error}` };
      }
    } else if (action.type === 'reposition') {
      if (typeof action.slotA !== 'number' || typeof action.slotB !== 'number') {
        return { valid: false, reason: `Invalid reposition slots at index ${i}.` };
      }
      const res = repositionHero(state, action.slotA, action.slotB);
      if (!res.ok) {
        return { valid: false, reason: `Action ${i} failed: ${res.error}` };
      }
    } else if (action.type === 'end_turn') {
      const res = endTurn(state);
      if (!res.ok) {
        return { valid: false, reason: `Action ${i} failed: ${res.error}` };
      }
    } else {
      return { valid: false, reason: `Unsupported action type at index ${i}.` };
    }
  }

  if (state.status === 'active') {
    return { valid: false, reason: 'Submitted run has not reached victory or defeat.' };
  }

  const scoreBreakdown = computeScoreBreakdown(state);
  return { valid: true, state, scoreBreakdown };
}
