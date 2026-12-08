import type {
  CommunityRaidState,
  DailyEncounter,
  DailyLeaderboardEntry,
  HeroId,
  MedalTier,
  PlayerAction,
  PlayerProfileStats,
  RunMode,
  ScoreBreakdown,
} from './incursion/types';

export type DailyAttemptSummary = {
  dateKey: string;
  challengeNumber: number;
  score: number;
  victory: boolean;
  turns: number;
  maxTurns: number;
  heroes: HeroId[];
  hpRemaining: number;
  medal: MedalTier;
  bonusObjectiveMet: boolean;
  turnEmojis: string[];
  synergiesUsed: string[];
  scoreBreakdown: ScoreBreakdown;
};

export type DailyStateResponse = {
  status: 'success';
  postId: string;
  username: string;
  isSignedIn: boolean;
  dateKey: string;
  encounter: DailyEncounter;
  rankedAttemptUsed: boolean;
  rankedResult: DailyAttemptSummary | null;
  profile: PlayerProfileStats;
  communityRaid: CommunityRaidState;
  leaderboard: DailyLeaderboardEntry[];
  userRank: number | null;
  totalDailyPlayers: number;
  joinedSubreddit: boolean;
};

export type SubmitRunRequest = {
  dateKey: string;
  mode: RunMode;
  heroIds: HeroId[];
  actions: PlayerAction[];
};

export type SubmitRunResponse = {
  status: 'success';
  mode: RunMode;
  recordedAsRanked: boolean;
  challengeNumber: number;
  victory: boolean;
  turns: number;
  maxTurns: number;
  hpRemaining: number;
  medal: MedalTier;
  bonusObjectiveMet: boolean;
  turnEmojis: string[];
  synergiesUsed: string[];
  scoreBreakdown: ScoreBreakdown;
  profile: PlayerProfileStats;
  communityRaid: CommunityRaidState;
  leaderboard: DailyLeaderboardEntry[];
  userRank: number | null;
  totalDailyPlayers: number;
};

export type DailyLeaderboardResponse = {
  status: 'success';
  dateKey: string;
  leaderboard: DailyLeaderboardEntry[];
  userRank: number | null;
  userEntry: DailyLeaderboardEntry | null;
  totalDailyPlayers: number;
};

export type ShareResultRequest = {
  dateKey: string;
  customNote?: string;
};

export type ShareResultResponse = {
  status: 'success';
  commentId: string;
  commentText: string;
};

export type InitResponse = {
  type: 'init';
  postId: string;
  username: string;
  dateKey: string;
};
