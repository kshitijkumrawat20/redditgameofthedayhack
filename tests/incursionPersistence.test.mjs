import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createBattleState,
  endTurn,
  findReadySynergyForHero,
  getEffectiveCardCost,
  playCard,
} from '../src/shared/incursion/engine.ts';
import { CARDS, MISSIONS } from '../src/shared/incursion/catalog.ts';
import {
  getDailyStatePayload,
  getPreviousUtcDateKey,
  loadCommunityRaid,
  loadDailyLeaderboard,
  validateAndPersistRun,
} from '../src/server/core/incursionStore.ts';

function createMemoryRedis() {
  const kv = new Map();
  const zsets = new Map();

  return {
    async get(key) {
      return kv.get(key);
    },
    async set(key, value) {
      kv.set(key, value);
      return 'OK';
    },
    async incrBy(key, value) {
      const curr = parseInt(kv.get(key) ?? '0', 10) || 0;
      const next = curr + value;
      kv.set(key, String(next));
      return next;
    },
    async zAdd(key, ...members) {
      let map = zsets.get(key);
      if (!map) {
        map = new Map();
        zsets.set(key, map);
      }
      for (const m of members) {
        map.set(m.member, m.score);
      }
      return members.length;
    },
    async zRange(key, start, stop, options) {
      const map = zsets.get(key);
      if (!map) return [];
      const arr = [...map.entries()].map(([member, score]) => ({ member, score }));
      arr.sort((a, b) => (options.reverse ? b.score - a.score : a.score - b.score));
      const end = stop < 0 ? arr.length + 1 + stop : stop + 1;
      return arr.slice(start, end);
    },
    async zScore(key, member) {
      return zsets.get(key)?.get(member);
    },
    async zRank(key, member) {
      const map = zsets.get(key);
      if (!map || !map.has(member)) return undefined;
      const arr = [...map.entries()].map(([m, s]) => ({ member: m, score: s }));
      arr.sort((a, b) => a.score - b.score);
      const idx = arr.findIndex((e) => e.member === member);
      return idx >= 0 ? idx : undefined;
    },
    async zCard(key) {
      return zsets.get(key)?.size ?? 0;
    },
  };
}

function generateLegalRunActions(dateKey, heroIds) {
  const state = createBattleState(dateKey, heroIds, 'ranked');
  const actions = [];
  let guard = 0;
  while (state.status === 'active' && guard < 100) {
    guard += 1;
    const candidates = state.hand
      .map((inst) => {
        const def = CARDS[inst.cardId];
        const cost = getEffectiveCardCost(state, def);
        const triggersSyn = findReadySynergyForHero(state, inst.heroId) ? 1 : 0;
        const score =
          triggersSyn * 100 +
          (def.energyGain ?? 0) * 40 +
          (def.damage ?? 0) * (def.hits ?? 1) +
          (def.block ?? 0) * 0.6;
        return { inst, cost, score };
      })
      .filter((x) => x.cost <= state.energy)
      .sort((a, b) => b.score - a.score);

    if (candidates.length > 0 && playCard(state, candidates[0].inst.instanceId).ok) {
      actions.push({ type: 'play_card', instanceId: candidates[0].inst.instanceId });
      continue;
    }
    if (state.status === 'active') {
      endTurn(state);
      actions.push({ type: 'end_turn' });
    }
  }
  return { actions, state };
}

test('ranked runs contribute at most once to Community Raid even on duplicate retries and practice runs', async () => {
  const redis = createMemoryRedis();
  const dateKey = '2026-12-08';
  const heroes = ['solaris', 'marrow', 'kestrel'];
  const { actions, state } = generateLegalRunActions(dateKey, heroes);

  const first = await validateAndPersistRun({
    redis,
    dateKey,
    currentUtcDateKey: dateKey,
    mode: 'ranked',
    heroIds: heroes,
    actions,
    playerId: 't2_alice',
    username: 'Alice',
  });
  assert.equal(first.ok, true);
  if (first.ok) {
    assert.equal(first.response.recordedAsRanked, true);
    assert.equal(first.response.communityRaid.totalDamage, state.damageDealtTotal);
    assert.equal(first.response.communityRaid.participants, 1);
    assert.equal(first.response.communityRaid.userContribution, state.damageDealtTotal);
  }

  // Duplicate ranked retry must return 409 and NOT add raid damage again
  const duplicate = await validateAndPersistRun({
    redis,
    dateKey,
    currentUtcDateKey: dateKey,
    mode: 'ranked',
    heroIds: heroes,
    actions,
    playerId: 't2_alice',
    username: 'Alice',
  });
  assert.equal(duplicate.ok, false);
  if (!duplicate.ok) {
    assert.equal(duplicate.statusCode, 409);
  }

  // Practice run must NOT increment raid damage or participants
  const practice = await validateAndPersistRun({
    redis,
    dateKey,
    currentUtcDateKey: dateKey,
    mode: 'practice',
    heroIds: ['volt9', 'kestrel', 'vesper'],
    actions: generateLegalRunActions(dateKey, ['volt9', 'kestrel', 'vesper']).actions,
    playerId: 't2_alice',
    username: 'Alice',
  });
  assert.equal(practice.ok, true);

  const raidAfter = await loadCommunityRaid(redis, dateKey, 't2_alice');
  assert.equal(raidAfter.totalDamage, state.damageDealtTotal);
  assert.equal(raidAfter.participants, 1);

  const statePayload = await getDailyStatePayload({
    redis,
    postId: 't3_post1',
    playerId: 't2_alice',
    username: 'Alice',
    dateKey,
  });
  assert.equal(statePayload.rankedAttemptUsed, true);
  assert.equal(statePayload.communityRaid.participants, 1);
});

test('Redis persistence tracks leaderboard descending, medals, and multi-day streaks across daily rollover', async () => {
  const redis = createMemoryRedis();
  assert.equal(getPreviousUtcDateKey('2026-12-08'), '2026-12-07');

  const d1State = await getDailyStatePayload({
    redis,
    postId: 'p1',
    playerId: 't2_hero',
    username: 'Hero1',
    dateKey: '2026-12-06',
  });
  const d1Heroes = [...MISSIONS[d1State.encounter.missionId].recommendedTeam];
  const run1 = generateLegalRunActions('2026-12-06', d1Heroes);
  assert.equal(run1.state.status, 'victory');

  const res1 = await validateAndPersistRun({
    redis,
    dateKey: '2026-12-06',
    currentUtcDateKey: '2026-12-06',
    mode: 'ranked',
    heroIds: d1Heroes,
    actions: run1.actions,
    playerId: 't2_hero',
    username: 'Hero1',
  });
  assert.equal(res1.ok, true);
  if (res1.ok) {
    assert.equal(res1.response.profile.currentStreak, 1);
    assert.equal(res1.response.profile.wins, 1);
  }

  const d2State = await getDailyStatePayload({
    redis,
    postId: 'p2',
    playerId: 't2_hero',
    username: 'Hero1',
    dateKey: '2026-12-07',
  });
  const d2Heroes = [...MISSIONS[d2State.encounter.missionId].recommendedTeam];
  const run2 = generateLegalRunActions('2026-12-07', d2Heroes);
  assert.equal(run2.state.status, 'victory');

  const res2 = await validateAndPersistRun({
    redis,
    dateKey: '2026-12-07',
    currentUtcDateKey: '2026-12-07',
    mode: 'ranked',
    heroIds: d2Heroes,
    actions: run2.actions,
    playerId: 't2_hero',
    username: 'Hero1',
  });
  assert.equal(res2.ok, true);
  if (res2.ok) {
    assert.equal(res2.response.profile.currentStreak, 2);
    assert.equal(res2.response.profile.bestStreak, 2);
    assert.ok(res2.response.profile.goldMedals + res2.response.profile.silverMedals >= 2);
  }

  const lb = await loadDailyLeaderboard(redis, '2026-12-07', 'Hero1', 10);
  assert.equal(lb.totalDailyPlayers, 1);
  assert.equal(lb.userRank, 1);
});
