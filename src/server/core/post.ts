import { reddit, context } from '@devvit/web/server';
import { EntrypointHeight } from '@devvit/protos/types/reddit/devvit/post/v1/post.js';
import { MISSIONS } from '../../shared/incursion/catalog';
import { generateDailyEncounter } from '../../shared/incursion/engine';
import { getThemeManifest } from '../../shared/incursion/themeManifest';
import { getUtcDateKey } from '../../shared/seed';

export const createPost = async () => {
  const subredditName = context.subredditName;
  if (!subredditName) {
    throw new Error('Subreddit name not found in context');
  }

  const dateKey = getUtcDateKey();
  const encounter = generateDailyEncounter(dateKey);
  const mission = MISSIONS[encounter.missionId];
  const manifest = getThemeManifest();
  const missionTitle = manifest.missionMeta[mission.id]?.title ?? mission.title;
  const title = `${manifest.title} #${encounter.challengeNumber} [${dateKey}]: ${missionTitle} (${mission.maxTurns} Turns)`;

  console.log(`[post] Creating daily post: "${title}" in r/${subredditName}`);

  const post = await reddit.submitCustomPost({
    subredditName,
    title,
    entry: 'default',
    styles: {
      height: EntrypointHeight.TALL,
      backgroundColorDark: '#050812',
    },
  });

  return post;
};
