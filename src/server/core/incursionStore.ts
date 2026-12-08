import { MISSIONS } from '../../shared/incursion/catalog';
import {
  computeMedalTier,
  generateDailyEncounter,
  isBonusObjectiveMet,
  replayAndValidateRun,
} from '../../shared/incursion/engine';
import type {
  CommunityRaidState,
  DailyLeaderboardEntry,
  HeroId,
  MedalTier,
  PlayerAction,
  PlayerProfileStats,
  RunMode,
} from '../../shared/incursion/types';
import type {
  DailyAttemptSummary,
  DailyLeaderboardResponse,
  DailyStateResponse,
  SubmitRunResponse,
} from '../../shared/api';
import { getUtcDateKey, isValidUtcDateKey } from '../../shared/seed';

export const COMMUNITY_RAID_GOAL = 1200;

export interface RedisLike {
  get(key: string): Promise<string | undefined>;
  set(key: string, value: string): Promise<unknown>;
  incrBy(key: string, value: number): Promise<number>;
  zAdd(key: string, ...members: Array<{ member: string; score: number }>): Promise<unknown>;
  zRange(
    key: string,
    start: number,
    stop: number,
    options: { by: 'rank'; reverse?: boolean }
  ): Promise<Array<{ member: string; score: number }>>;
  zScore(key: string, member: string): Promise<number | undefined>;
  zRank(key: string, member: string): Promise<number | undefined>;
  zCard(key: string): Promise<number>;
}

export function getPreviousUtcDateKey(dateKey: string): string {
  const [yStr, mStr, dStr] = dateKey.split('-');
  const y = Number(yStr);
  const m = Number(mStr);
  const d = Number(dStr);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() - 1);
  return getUtcDateKey(dt);
}

const profileKey = (playerId: string): string => `incursion:profile:v1:${playerId}`;
const attemptKey = (dateKey: string, playerId: string): string =>
  `incursion:daily:${dateKey}:attempt:${playerId}`;
const leaderboardKey = (dateKey: string): string => `incursion:daily:${dateKey}:lb`;
const metaKey = (dateKey: string, username: string): string =>
  `incursion:daily:${dateKey}:meta:${username}`;
const joinedKey = (playerId: string): string => `incursion:joined:${playerId}`;
const raidDamageKey = (dateKey: string): string => `incursion:raid:${dateKey}:damage`;
const raidParticipantsKey = (dateKey: string): string => `incursion:raid:${dateKey}:participants`;
const raidContribKey = (dateKey: string, playerId: string): string =>
  `incursion:raid:${dateKey}:contrib:${playerId}`;

export function createDefaultProfile(username: string): PlayerProfileStats {
  return {
    username,
    bestScore: 0,
    wins: 0,
    gamesPlayed: 0,
    currentStreak: 0,
    bestStreak: 0,
    goldMedals: 0,
    silverMedals: 0,
    bronzeMedals: 0,
    lastPlayedDate: null,
    lastWinDate: null,
  };
}

export async function loadPlayerProfile(
  redis: RedisLike,
  playerId: string | null,
  username: string
): Promise<PlayerProfileStats> {
  if (!playerId) return createDefaultProfile(username);
  const raw = await redis.get(profileKey(playerId));
  if (!raw) return createDefaultProfile(username);
  try {
    const parsed = JSON.parse(raw) as Partial<PlayerProfileStats>;
    return {
      username,
      bestScore: typeof parsed.bestScore === 'number' ? parsed.bestScore : 0,
      wins: typeof parsed.wins === 'number' ? parsed.wins : 0,
      gamesPlayed: typeof parsed.gamesPlayed === 'number' ? parsed.gamesPlayed : 0,
      currentStreak: typeof parsed.currentStreak === 'number' ? parsed.currentStreak : 0,
      bestStreak: typeof parsed.bestStreak === 'number' ? parsed.bestStreak : 0,
      goldMedals: typeof parsed.goldMedals === 'number' ? parsed.goldMedals : 0,
      silverMedals: typeof parsed.silverMedals === 'number' ? parsed.silverMedals : 0,
      bronzeMedals: typeof parsed.bronzeMedals === 'number' ? parsed.bronzeMedals : 0,
      lastPlayedDate: typeof parsed.lastPlayedDate === 'string' ? parsed.lastPlayedDate : null,
      lastWinDate: typeof parsed.lastWinDate === 'string' ? parsed.lastWinDate : null,
    };
  } catch {
    return createDefaultProfile(username);
  }
}

export async function loadDailyAttempt(
  redis: RedisLike,
  dateKey: string,
  playerId: string | null
): Promise<DailyAttemptSummary | null> {
  if (!playerId) return null;
  const raw = await redis.get(attemptKey(dateKey, playerId));
  if (!raw) return null;
  try {
    return JSON.parse(raw) as DailyAttemptSummary;
  } catch {
    return null;
  }
}

export async function loadCommunityRaid(
  redis: RedisLike,
  dateKey: string,
  playerId: string | null
): Promise<CommunityRaidState> {
  const [dmgStr, partStr, contribStr] = await Promise.all([
    redis.get(raidDamageKey(dateKey)),
    redis.get(raidParticipantsKey(dateKey)),
    playerId ? redis.get(raidContribKey(dateKey, playerId)) : Promise.resolve(undefined),
  ]);

  const totalDamage = dmgStr ? Math.max(0, parseInt(dmgStr, 10) || 0) : 0;
  const participants = partStr ? Math.max(0, parseInt(partStr, 10) || 0) : 0;
  const userContribution = contribStr ? Math.max(0, parseInt(contribStr, 10) || 0) : 0;

  return {
    dateKey,
    totalDamage,
    goalDamage: COMMUNITY_RAID_GOAL,
    participants,
    userContribution,
    communityVictory: totalDamage >= COMMUNITY_RAID_GOAL,
  };
}

export async function loadDailyLeaderboard(
  redis: RedisLike,
  dateKey: string,
  username: string | null,
  limit = 15
): Promise<DailyLeaderboardResponse> {
  const lbKey = leaderboardKey(dateKey);
  const [rawTop, totalDailyPlayers] = await Promise.all([
    redis.zRange(lbKey, 0, Math.max(0, limit - 1), { by: 'rank', reverse: true }),
    redis.zCard(lbKey),
  ]);

  const metas = await Promise.all(
    rawTop.map(async (entry) => {
      const rawMeta = await redis.get(metaKey(dateKey, entry.member));
      if (!rawMeta) return null;
      try {
        return JSON.parse(rawMeta) as {
          victory?: boolean;
          turns?: number;
          heroes?: HeroId[];
          hpRemaining?: number;
          medal?: MedalTier;
        };
      } catch {
        return null;
      }
    })
  );

  const leaderboard: DailyLeaderboardEntry[] = rawTop.map((entry, idx) => {
    const meta = metas[idx];
    return {
      rank: idx + 1,
      username: entry.member,
      score: entry.score,
      victory: Boolean(meta?.victory),
      turns: typeof meta?.turns === 'number' ? meta.turns : 0,
      heroes: Array.isArray(meta?.heroes) ? meta.heroes : [],
      hpRemaining: typeof meta?.hpRemaining === 'number' ? meta.hpRemaining : 0,
      medal: meta?.medal ?? (meta?.victory ? 'silver' : 'none'),
    };
  });

  let userRank: number | null = null;
  let userEntry: DailyLeaderboardEntry | null = null;
  if (username) {
    const [ascRank, score] = await Promise.all([
      redis.zRank(lbKey, username),
      redis.zScore(lbKey, username),
    ]);
    if (ascRank !== undefined && score !== undefined) {
      userRank = totalDailyPlayers - ascRank;
      const inTop = leaderboard.find((e) => e.username === username);
      if (inTop) {
        userEntry = inTop;
      } else {
        const rawUserMeta = await redis.get(metaKey(dateKey, username));
        let parsedMeta: {
          victory?: boolean;
          turns?: number;
          heroes?: HeroId[];
          hpRemaining?: number;
          medal?: MedalTier;
        } | null = null;
        if (rawUserMeta) {
          try {
            parsedMeta = JSON.parse(rawUserMeta);
          } catch {
            parsedMeta = null;
          }
        }
        userEntry = {
          rank: userRank,
          username,
          score,
          victory: Boolean(parsedMeta?.victory),
          turns: typeof parsedMeta?.turns === 'number' ? parsedMeta.turns : 0,
          heroes: Array.isArray(parsedMeta?.heroes) ? parsedMeta.heroes : [],
          hpRemaining: typeof parsedMeta?.hpRemaining === 'number' ? parsedMeta.hpRemaining : 0,
          medal: parsedMeta?.medal ?? (parsedMeta?.victory ? 'silver' : 'none'),
        };
      }
    }
  }

  return {
    status: 'success',
    dateKey,
    leaderboard,
    userRank,
    userEntry,
    totalDailyPlayers,
  };
}

export async function getDailyStatePayload(params: {
  redis: RedisLike;
  postId: string;
  playerId: string | null;
  username: string | null;
  dateKey?: string;
}): Promise<DailyStateResponse> {
  const dateKey =
    params.dateKey && isValidUtcDateKey(params.dateKey) ? params.dateKey : getUtcDateKey();
  const displayUsername = params.username ?? 'Guest Pilot';
  const encounter = generateDailyEncounter(dateKey);

  const [profile, rankedResult, communityRaid, lb, joinedRaw] = await Promise.all([
    loadPlayerProfile(params.redis, params.playerId, displayUsername),
    loadDailyAttempt(params.redis, dateKey, params.playerId),
    loadCommunityRaid(params.redis, dateKey, params.playerId),
    loadDailyLeaderboard(params.redis, dateKey, params.username),
    params.playerId ? params.redis.get(joinedKey(params.playerId)) : Promise.resolve(undefined),
  ]);

  return {
    status: 'success',
    postId: params.postId,
    username: displayUsername,
    isSignedIn: Boolean(params.playerId && params.username),
    dateKey,
    encounter,
    rankedAttemptUsed: rankedResult !== null,
    rankedResult,
    profile,
    communityRaid,
    leaderboard: lb.leaderboard,
    userRank: lb.userRank,
    totalDailyPlayers: lb.totalDailyPlayers,
    joinedSubreddit: joinedRaw === 'true',
  };
}

export type SubmitRunError = {
  ok: false;
  statusCode: 400 | 401 | 409;
  message: string;
};

export type SubmitRunSuccess = {
  ok: true;
  response: SubmitRunResponse;
};

export async function validateAndPersistRun(params: {
  redis: RedisLike;
  dateKey: string;
  currentUtcDateKey: string;
  mode: RunMode;
  heroIds: readonly unknown[];
  actions: readonly PlayerAction[];
  playerId: string | null;
  username: string | null;
}): Promise<SubmitRunSuccess | SubmitRunError> {
  const { redis, dateKey, currentUtcDateKey, mode, heroIds, actions, playerId, username } = params;

  if (!isValidUtcDateKey(dateKey) || dateKey !== currentUtcDateKey) {
    return {
      ok: false,
      statusCode: 400,
      message: `Daily challenge is locked to today's UTC date (${currentUtcDateKey}).`,
    };
  }

  const replay = replayAndValidateRun(dateKey, heroIds, actions, mode);
  if (!replay.valid) {
    return { ok: false, statusCode: 400, message: replay.reason };
  }

  const { state, scoreBreakdown } = replay;
  const victory = state.status === 'victory';
  const hpRemaining = state.heroes.reduce((sum, h) => sum + (h.alive ? h.hp : 0), 0);
  const selectedHeroes = state.heroes.map((h) => h.id);
  const bonusObjectiveMet = isBonusObjectiveMet(state);
  const medal = computeMedalTier(state, scoreBreakdown);
  const turnEmojis = state.turnHistory.map((t) => t.emoji);
  const synergiesUsed = [...new Set(state.synergyNamesUsed)];
  const mission = MISSIONS[state.missionId];

  if (mode === 'ranked') {
    if (!playerId || !username) {
      return {
        ok: false,
        statusCode: 401,
        message: 'Sign in with a Reddit account to submit ranked daily attempts.',
      };
    }

    const existingAttempt = await loadDailyAttempt(redis, dateKey, playerId);
    if (existingAttempt) {
      return {
        ok: false,
        statusCode: 409,
        message: 'Ranked daily attempt already completed for today. Switch to Practice mode!',
      };
    }

    const summary: DailyAttemptSummary = {
      dateKey,
      challengeNumber: state.challengeNumber,
      score: scoreBreakdown.totalScore,
      victory,
      turns: state.turn,
      maxTurns: mission.maxTurns,
      heroes: selectedHeroes,
      hpRemaining,
      medal,
      bonusObjectiveMet,
      turnEmojis,
      synergiesUsed,
      scoreBreakdown,
    };

    const profile = await loadPlayerProfile(redis, playerId, username);
    const prevDate = getPreviousUtcDateKey(dateKey);

    profile.gamesPlayed += 1;
    profile.lastPlayedDate = dateKey;
    profile.bestScore = Math.max(profile.bestScore, scoreBreakdown.totalScore);
    if (medal === 'gold') profile.goldMedals += 1;
    else if (medal === 'silver') profile.silverMedals += 1;
    else if (medal === 'bronze') profile.bronzeMedals += 1;

    if (victory) {
      profile.wins += 1;
      if (profile.lastWinDate === prevDate) {
        profile.currentStreak += 1;
      } else if (profile.lastWinDate !== dateKey) {
        profile.currentStreak = 1;
      }
      profile.bestStreak = Math.max(profile.bestStreak, profile.currentStreak);
      profile.lastWinDate = dateKey;
    } else if (profile.lastWinDate !== dateKey) {
      profile.currentStreak = 0;
    }

    // Idempotent Community Raid contribution (guarded per playerId + dateKey)
    const existingContrib = await redis.get(raidContribKey(dateKey, playerId));
    const raidDamageToAdd = existingContrib === undefined ? state.damageDealtTotal : 0;

    await Promise.all([
      redis.set(attemptKey(dateKey, playerId), JSON.stringify(summary)),
      redis.set(profileKey(playerId), JSON.stringify(profile)),
      redis.zAdd(leaderboardKey(dateKey), {
        member: username,
        score: scoreBreakdown.totalScore,
      }),
      redis.set(
        metaKey(dateKey, username),
        JSON.stringify({
          victory,
          turns: state.turn,
          heroes: selectedHeroes,
          hpRemaining,
          medal,
        })
      ),
      ...(existingContrib === undefined
        ? [
            redis.set(raidContribKey(dateKey, playerId), String(raidDamageToAdd)),
            redis.incrBy(raidDamageKey(dateKey), raidDamageToAdd),
            redis.incrBy(raidParticipantsKey(dateKey), 1),
          ]
        : []),
    ]);

    const [lb, communityRaid] = await Promise.all([
      loadDailyLeaderboard(redis, dateKey, username),
      loadCommunityRaid(redis, dateKey, playerId),
    ]);

    return {
      ok: true,
      response: {
        status: 'success',
        mode: 'ranked',
        recordedAsRanked: true,
        challengeNumber: state.challengeNumber,
        victory,
        turns: state.turn,
        maxTurns: mission.maxTurns,
        hpRemaining,
        medal,
        bonusObjectiveMet,
        turnEmojis,
        synergiesUsed,
        scoreBreakdown,
        profile,
        communityRaid,
        leaderboard: lb.leaderboard,
        userRank: lb.userRank,
        totalDailyPlayers: lb.totalDailyPlayers,
      },
    };
  }

  const displayUsername = username ?? 'Guest Pilot';
  const [profile, lb, communityRaid] = await Promise.all([
    loadPlayerProfile(redis, playerId, displayUsername),
    loadDailyLeaderboard(redis, dateKey, username),
    loadCommunityRaid(redis, dateKey, playerId),
  ]);

  return {
    ok: true,
    response: {
      status: 'success',
      mode: 'practice',
      recordedAsRanked: false,
      challengeNumber: state.challengeNumber,
      victory,
      turns: state.turn,
      maxTurns: mission.maxTurns,
      hpRemaining,
      medal,
      bonusObjectiveMet,
      turnEmojis,
      synergiesUsed,
      scoreBreakdown,
      profile,
      communityRaid,
      leaderboard: lb.leaderboard,
      userRank: lb.userRank,
      totalDailyPlayers: lb.totalDailyPlayers,
    },
  };
}
