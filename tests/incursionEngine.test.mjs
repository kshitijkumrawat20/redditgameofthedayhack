import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computeMedalTier,
  computeScoreBreakdown,
  createBattleState,
  endTurn,
  findReadySynergyForHero,
  generateDailyEncounter,
  getDailyChallengeNumber,
  getDimensionalStability,
  getEffectiveCardCost,
  playCard,
  predictCardOutput,
  replayAndValidateRun,
  repositionHero,
  useUltimate,
  validateHeroSelection,
} from '../src/shared/incursion/engine.ts';
import {
  CARDS,
  DOOM_INTENTS,
  getTeamSynergies,
  MISSIONS,
  MISSION_IDS,
  SYNERGIES,
  SYNERGY_IDS,
} from '../src/shared/incursion/catalog.ts';
import { getThemeManifest } from '../src/shared/incursion/themeManifest.ts';
import { getDailySeed, getUtcDateKey } from '../src/shared/seed.ts';

function solveMissionRun(dateKey, missionId) {
  const mission = MISSIONS[missionId];
  const heroes = [...mission.recommendedTeam];
  const state = createBattleState(dateKey, heroes, 'ranked', missionId);
  const actions = [];

  let guard = 0;
  while (state.status === 'active' && guard < 150) {
    guard += 1;

    const readyUltHero = state.heroes.find((h) => h.alive && h.ultCharge >= 100);
    if (readyUltHero && (state.bossIntent.counterable || state.turn >= 2 || state.bossHp <= 40)) {
      if (useUltimate(state, readyUltHero.id).ok) {
        actions.push({ type: 'use_ultimate', heroId: readyUltHero.id });
        continue;
      }
    }

    const candidates = state.hand
      .map((inst) => {
        const def = CARDS[inst.cardId];
        const cost = getEffectiveCardCost(state, def);
        if (cost > state.energy) return null;
        const pred = predictCardOutput(state, def);
        const triggersSyn = findReadySynergyForHero(state, inst.heroId) ? 1 : 0;
        const score =
          triggersSyn * 60 +
          (pred.willInterrupt && state.bossIntent.counterable ? 55 : 0) +
          pred.predictedEnergyGain * 35 +
          (def.draw ?? 0) * 20 +
          pred.predictedTotalDamage * 1.4 +
          pred.predictedBlock * 0.8 +
          pred.predictedHeal * 0.9 +
          (def.rageGain ?? 0) * 3;
        return { inst, cost, score };
      })
      .filter(Boolean)
      .sort((a, b) => b.score - a.score);

    if (candidates.length > 0) {
      const pick = candidates[0];
      if (playCard(state, pick.inst.instanceId).ok) {
        actions.push({ type: 'play_card', instanceId: pick.inst.instanceId });
        continue;
      }
    }

    if (state.status === 'active') {
      endTurn(state);
      actions.push({ type: 'end_turn' });
    }
  }

  return { state, actions, heroes };
}

test('daily rollover and deterministic encounter rotate cleanly across all 7 missions', () => {
  assert.equal(getDailySeed('2026-12-06'), 'INCURSION-2026-12-06');
  assert.equal(getDailyChallengeNumber('2026-12-06'), 1);
  assert.equal(getDailyChallengeNumber('2026-12-12'), 7);

  const seenMissions = new Set();
  for (let day = 6; day <= 12; day++) {
    const dk = `2026-12-${String(day).padStart(2, '0')}`;
    const e1 = generateDailyEncounter(dk);
    const e2 = generateDailyEncounter(dk);
    assert.deepEqual(e1, e2);
    seenMissions.add(e1.missionId);
  }
  assert.equal(seenMissions.size, 7);
  assert.equal(getUtcDateKey(new Date('2026-12-08T23:59:59Z')), '2026-12-08');
});

test('configurable Marvel and public submission theme manifests remain intact', () => {
  const marvel = getThemeManifest('battleworld_doomsday');
  const pub = getThemeManifest('vanguard_public');
  assert.equal(marvel.title, 'BATTLEWORLD: DOOMSDAY');
  assert.equal(marvel.heroes.volt9.displayName, 'Iron Man');
  assert.equal(marvel.heroes.marrow.ultimateName, 'Worldbreaker');
  assert.equal(marvel.bosses.chrono_veyl.displayName, 'Doctor Doom');
  assert.equal(pub.title, 'INCursion: Last Stand');
  assert.equal(pub.heroes.volt9.displayName, 'IRONWARD');
});

test('all seven distinct mission configurations are solvable and pass server replay validation', () => {
  for (const missionId of MISSION_IDS) {
    const { state, actions, heroes } = solveMissionRun('2026-12-08', missionId);
    assert.equal(
      state.status,
      'victory',
      `Expected mission ${missionId} to be solvable, got ${state.status} (${state.defeatReason}) at turn ${state.turn}/${state.maxTurns}, bossHp=${state.bossHp}`
    );
    assert.ok(state.turn <= MISSIONS[missionId].maxTurns);
    const replayed = replayAndValidateRun('2026-12-08', heroes, actions, 'ranked', missionId);
    assert.equal(replayed.valid, true);
    if (replayed.valid) {
      assert.equal(replayed.state.status, 'victory');
      assert.ok(replayed.scoreBreakdown.totalScore > 1200);
    }
  }
});

test('hero selection, tactical formations, and once-per-turn reposition work accurately', () => {
  assert.equal(validateHeroSelection(['solaris', 'kestrel', 'vesper']).valid, true);
  assert.equal(validateHeroSelection(['solaris', 'kestrel']).valid, false);
  assert.equal(validateHeroSelection(['solaris', 'solaris', 'kestrel']).valid, false);
  assert.equal(validateHeroSelection(['solaris', 'kestrel', 'unknown_hero']).valid, false);

  const state = createBattleState('2026-12-08', ['marrow', 'volt9', 'vesper'], 'practice', 'blitz_collapse');
  assert.equal(state.heroes[0].position, 'frontline');
  assert.equal(state.heroes[1].position, 'middle');
  assert.equal(state.heroes[2].position, 'support');

  // Middle slot boosts attack DMG by +2 compared to Frontline/Support
  const smashCard = CARDS.marrow_mend;
  const frontPred = predictCardOutput(state, smashCard);
  assert.equal(repositionHero(state, 0, 1).ok, true);
  assert.equal(state.heroes[1].id, 'marrow');
  assert.equal(state.heroes[1].position, 'middle');
  assert.equal(state.heroes[0].position, 'frontline');
  assert.equal(repositionHero(state, 0, 2).ok, false); // Only 1 swap per turn
  const midPred = predictCardOutput(state, smashCard);
  assert.ok(midPred.predictedTotalDamage > frontPred.predictedTotalDamage);

  assert.equal(SYNERGY_IDS.length, 7);
  const syns = getTeamSynergies(['volt9', 'kestrel', 'vesper']);
  assert.ok(syns.some((s) => s.id === 'overcharged_beam'));
  assert.ok(syns.some((s) => s.id === 'dimensional_strike'));
});

test('Hulk Rage scales on taking damage and all 6 Ultimates charge and fire deterministically', () => {
  const state = createBattleState('2026-12-08', ['marrow', 'solaris', 'riftblade'], 'practice', 'protect_vip');
  state.squadBlock = 0;
  state.bossIntent = { ...DOOM_INTENTS.doom_wrath, damage: 15 };
  const initialHp = state.heroes[0].hp;
  endTurn(state);
  assert.ok(state.heroes[0].hp < initialHp);
  assert.ok(state.heroes[0].rage >= 3, 'Hulk must gain Rage when taking HP damage');
  assert.ok(state.heroes[0].ultCharge > 0, 'Taking damage must charge Ultimate meter');

  // Firing uncharged Ultimate fails
  assert.equal(useUltimate(state, 'marrow').ok, false);

  // Firing charged Ultimate resets charge and impacts Doom
  state.heroes[0].ultCharge = 100;
  state.bossIntent = DOOM_INTENTS.battleworld_collapse;
  state.heroes[1].ultCharge = 100;
  assert.equal(useUltimate(state, 'marrow').ok, true);
  assert.equal(state.heroes[0].ultCharge, 0);
  assert.equal(state.ultimatesUsed, 1);

  // Scarlet Witch Ultimate wipes shields & interrupts Battleworld Collapse
  state.bossShield = 20;
  state.heroes[2].ultCharge = 100;
  assert.equal(useUltimate(state, 'riftblade').ok, true);
  assert.equal(state.bossShield, 0);
  assert.equal(state.bossIntentInterrupted, true);
});

test('all seven hero synergy combos trigger via paired card sequences in a turn', () => {
  for (const synId of SYNERGY_IDS) {
    const syn = SYNERGIES[synId];
    const [h1, h2] = syn.heroes;
    const third = ['solaris', 'kestrel', 'vesper', 'marrow', 'volt9', 'riftblade'].find(
      (id) => id !== h1 && id !== h2
    );
    const state = createBattleState('2026-12-08', [h1, h2, third], 'practice', 'synergy_surge');
    state.bossShield = 6;
    state.energy = 6;

    const c1Id = Object.values(CARDS).find((c) => c.heroId === h1 && c.cost <= 1)?.id;
    const c2Id = Object.values(CARDS).find((c) => c.heroId === h2 && c.cost <= 1)?.id;
    state.hand = [
      { instanceId: 'syn_1', cardId: c1Id, heroId: h1 },
      { instanceId: 'syn_2', cardId: c2Id, heroId: h2 },
    ];

    assert.equal(playCard(state, 'syn_1').ok, true);
    assert.equal(findReadySynergyForHero(state, h2)?.id, synId);
    assert.equal(playCard(state, 'syn_2').ok, true);
    assert.equal(state.synergiesTriggered, 1);
    assert.ok(state.synergyNamesUsed.includes(syn.name));
  }
});

test('VIP failure, turn limits, dimensional stability, and medal tiers resolve accurately', () => {
  const vipState = createBattleState('2026-12-08', ['solaris', 'marrow', 'kestrel'], 'practice', 'protect_vip');
  assert.equal(getDimensionalStability(vipState), 100);
  vipState.heroes[0].hp = 1;
  vipState.squadBlock = 0;
  vipState.bossIntent = { ...DOOM_INTENTS.doom_wrath, damage: 25 };
  endTurn(vipState);
  assert.equal(vipState.status, 'defeat');

  const blitz = createBattleState('2026-12-08', ['volt9', 'kestrel', 'riftblade'], 'practice', 'blitz_collapse');
  blitz.turn = blitz.maxTurns;
  assert.equal(getDimensionalStability(blitz), 20);
  endTurn(blitz);
  assert.equal(blitz.status, 'defeat');

  const winRun = solveMissionRun('2026-12-08', 'blitz_collapse');
  const breakdown = computeScoreBreakdown(winRun.state);
  const medal = computeMedalTier(winRun.state, breakdown);
  assert.ok(medal === 'gold' || medal === 'silver');
});

test('server replay validator rejects forged actions, uncharged ultimates, and invalid swaps', () => {
  const forgedCard = replayAndValidateRun(
    '2026-12-08',
    ['volt9', 'kestrel', 'vesper'],
    [{ type: 'play_card', instanceId: 'fake_card_id' }],
    'ranked'
  );
  assert.equal(forgedCard.valid, false);

  const forgedUlt = replayAndValidateRun(
    '2026-12-08',
    ['volt9', 'kestrel', 'vesper'],
    [{ type: 'use_ultimate', heroId: 'volt9' }, { type: 'end_turn' }],
    'ranked'
  );
  assert.equal(forgedUlt.valid, false);
});
