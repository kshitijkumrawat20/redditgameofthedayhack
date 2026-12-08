import { Hono } from 'hono';
import { context, redis, reddit } from '@devvit/web/server';
import type { InitResponse, ShareResultResponse } from '../../shared/api';
import type { PlayerAction, RunMode } from '../../shared/incursion/types';
import { MISSIONS } from '../../shared/incursion/catalog';
import { getThemeManifest } from '../../shared/incursion/themeManifest';
import { getUtcDateKey, isValidUtcDateKey } from '../../shared/seed';
import {
  getDailyStatePayload,
  loadDailyAttempt,
  loadDailyLeaderboard,
  validateAndPersistRun,
} from '../core/incursionStore';

type ErrorResponse = {
  status: 'error';
  message: string;
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

export const api = new Hono();

api.get('/init', async (c) => {
  const { postId } = context;
  if (!postId) {
    return c.json<ErrorResponse>({ status: 'error', message: 'postId is required' }, 400);
  }
  const username = (await reddit.getCurrentUsername()) ?? 'Guest Pilot';
  return c.json<InitResponse>({
    type: 'init',
    postId,
    username,
    dateKey: getUtcDateKey(),
  });
});

api.get('/daily/state', async (c) => {
  const postId = context.postId ?? 'local-preview';
  try {
    const username = (await reddit.getCurrentUsername()) ?? null;
    const playerId = context.userId ?? username ?? null;
    const payload = await getDailyStatePayload({
      redis,
      postId,
      playerId,
      username,
      dateKey: getUtcDateKey(),
    });
    return c.json(payload);
  } catch (error) {
    console.error('[api] /daily/state error:', error);
    return c.json<ErrorResponse>({ status: 'error', message: 'Failed to load daily state' }, 500);
  }
});

api.post('/daily/submit', async (c) => {
  try {
    const body: unknown = await c.req.json();
    if (!isRecord(body)) {
      return c.json<ErrorResponse>({ status: 'error', message: 'Invalid JSON payload' }, 400);
    }

    const dateKey = typeof body.dateKey === 'string' ? body.dateKey : '';
    const mode: RunMode = body.mode === 'practice' ? 'practice' : 'ranked';
    const heroIds = Array.isArray(body.heroIds) ? body.heroIds : [];
    const actions = Array.isArray(body.actions) ? (body.actions as PlayerAction[]) : [];

    const username = (await reddit.getCurrentUsername()) ?? null;
    const playerId = context.userId ?? username ?? null;

    const result = await validateAndPersistRun({
      redis,
      dateKey,
      currentUtcDateKey: getUtcDateKey(),
      mode,
      heroIds,
      actions,
      playerId,
      username,
    });

    if (!result.ok) {
      return c.json<ErrorResponse>({ status: 'error', message: result.message }, result.statusCode);
    }

    return c.json(result.response);
  } catch (error) {
    console.error('[api] /daily/submit error:', error);
    return c.json<ErrorResponse>({ status: 'error', message: 'Failed to submit daily run' }, 500);
  }
});

api.get('/daily/leaderboard', async (c) => {
  try {
    const queryDate = c.req.query('dateKey');
    const dateKey = queryDate && isValidUtcDateKey(queryDate) ? queryDate : getUtcDateKey();
    const username = (await reddit.getCurrentUsername()) ?? null;
    const lb = await loadDailyLeaderboard(redis, dateKey, username, 25);
    return c.json(lb);
  } catch (error) {
    console.error('[api] /daily/leaderboard error:', error);
    return c.json<ErrorResponse>({ status: 'error', message: 'Failed to load leaderboard' }, 500);
  }
});

api.post('/daily/share', async (c) => {
  const { postId } = context;
  if (!postId) {
    return c.json<ErrorResponse>({ status: 'error', message: 'postId is required' }, 400);
  }

  try {
    const body: unknown = await c.req.json();
    const dateKey =
      isRecord(body) && typeof body.dateKey === 'string' && isValidUtcDateKey(body.dateKey)
        ? body.dateKey
        : getUtcDateKey();
    const customNote =
      isRecord(body) && typeof body.customNote === 'string'
        ? body.customNote.trim().replace(/[\r\n\t]+/g, ' ').slice(0, 140)
        : '';

    const username = (await reddit.getCurrentUsername()) ?? null;
    const playerId = context.userId ?? username ?? null;
    if (!playerId || !username) {
      return c.json<ErrorResponse>(
        { status: 'error', message: 'Sign in to Reddit to post your battle report.' },
        401
      );
    }

    const attempt = await loadDailyAttempt(redis, dateKey, playerId);
    if (!attempt) {
      return c.json<ErrorResponse>(
        { status: 'error', message: 'Complete your ranked daily run before sharing.' },
        400
      );
    }

    const statePayload = await getDailyStatePayload({ redis, postId, playerId, username, dateKey });
    const manifest = getThemeManifest();
    const mission = MISSIONS[statePayload.encounter.missionId];
    const missionTitle = manifest.missionMeta[mission.id]?.title ?? mission.title;
    const medalIcon =
      attempt.medal === 'gold'
        ? '🥇'
        : attempt.medal === 'silver'
          ? '🥈'
          : attempt.medal === 'bronze'
            ? '🥉'
            : '💥';
    const outcomeTag = attempt.victory
      ? manifest.savedHeadline.replace('!', '')
      : manifest.lostHeadline;
    const rankStr = statePayload.userRank ? `Rank #${statePayload.userRank}` : 'Ranked';
    const timeline = attempt.turnEmojis.length > 0 ? attempt.turnEmojis.join(' ') : '⚔️';

    const lines = [
      `**${manifest.reportTitle} #${attempt.challengeNumber}** (${dateKey}) — **${outcomeTag}** ${medalIcon}`,
      `Mission: **${missionTitle}** | Turns: **${attempt.turns}/${attempt.maxTurns}** | Score: **${attempt.score.toLocaleString()}** | **${rankStr}** | 🔥 Streak: **${statePayload.profile.currentStreak}**`,
      `Timeline: ${timeline}`,
    ];
    if (customNote.length > 0) {
      lines.push(`> ${customNote}`);
    }
    lines.push(`*${manifest.sharePrompt}*`);
    const commentText = lines.join('\n\n');

    const formattedId: `t3_${string}` = postId.startsWith('t3_')
      ? `t3_${postId.slice(3)}`
      : `t3_${postId}`;

    const comment = await reddit.submitComment({
      id: formattedId,
      text: commentText,
      runAs: 'USER',
    });

    return c.json<ShareResultResponse>({
      status: 'success',
      commentId: comment.id,
      commentText,
    });
  } catch (error) {
    console.error('[api] /daily/share error:', error);
    return c.json<ErrorResponse>(
      { status: 'error', message: 'Could not post comment to thread' },
      500
    );
  }
});

api.post('/subscribe', async (c) => {
  const username = (await reddit.getCurrentUsername()) ?? null;
  const playerId = context.userId ?? username;
  if (!playerId) {
    return c.json<ErrorResponse>({ status: 'error', message: 'Signed-in player required' }, 401);
  }
  try {
    await reddit.subscribeToCurrentSubreddit();
  } catch (error) {
    console.error('[api] /subscribe error:', error);
  }
  await redis.set(`incursion:joined:${playerId}`, 'true');
  return c.json({ status: 'success' });
});
