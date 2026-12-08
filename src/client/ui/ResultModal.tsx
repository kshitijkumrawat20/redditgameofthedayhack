import { useState } from 'react';
import type { SubmitRunResponse } from '../../shared/api';
import type { HeroId, MissionId } from '../../shared/incursion/types';
import { getActiveTheme, getHeroPresentation, getThemedMissionMeta } from '../theme/rosterTheme';
import { UtcCountdown } from './UtcCountdown';

type ResultModalProps = {
  result: SubmitRunResponse;
  dateKey: string;
  missionId: MissionId;
  selectedHeroes: HeroId[];
  survivingHeroes: HeroId[];
  joinedSubreddit: boolean;
  onJoinSubreddit: () => void;
  onCopyReport: (text: string) => void;
  onShareResult: (customNote: string) => void;
  sharingBusy: boolean;
  hasSharedToday: boolean;
  onOpenLeaderboard: () => void;
  onPlayPracticeAgain: () => void;
  onChangeSquad: () => void;
};

export function ResultModal({
  result,
  dateKey,
  missionId,
  selectedHeroes,
  survivingHeroes,
  joinedSubreddit,
  onJoinSubreddit,
  onCopyReport,
  onShareResult,
  sharingBusy,
  hasSharedToday,
  onOpenLeaderboard,
  onPlayPracticeAgain,
  onChangeSquad,
}: ResultModalProps) {
  const [customNote, setCustomNote] = useState('');
  const theme = getActiveTheme();
  const { scoreBreakdown, profile, communityRaid } = result;
  const missionMeta = getThemedMissionMeta(missionId);
  const bestSynergy = result.synergiesUsed[0] ?? null;

  const medalBadge =
    result.medal === 'gold'
      ? { icon: '🥇', label: 'GOLD MEDAL', color: '#facc15' }
      : result.medal === 'silver'
        ? { icon: '🥈', label: 'SILVER MEDAL', color: '#e2e8f0' }
        : result.medal === 'bronze'
          ? { icon: '🥉', label: 'BRONZE MEDAL', color: '#f97316' }
          : { icon: '💥', label: 'NO MEDAL', color: '#94a3b8' };

  const timeline = result.turnEmojis.length > 0 ? result.turnEmojis.join(' ') : '⚔️';
  const rankLabel = result.userRank
    ? `Rank #${result.userRank}`
    : result.recordedAsRanked
      ? 'Ranked'
      : 'Practice';

  const battleReportText = [
    `${theme.reportTitle} #${result.challengeNumber} (${dateKey})`,
    `${missionMeta.title} — ${result.victory ? theme.savedHeadline.replace('!', '') : theme.lostHeadline} ${medalBadge.icon}`,
    `Turns: ${result.turns}/${result.maxTurns} | Score: ${scoreBreakdown.totalScore.toLocaleString()} | ${rankLabel} | 🔥 Streak: ${profile.currentStreak}`,
    `Timeline: ${timeline}`,
    theme.sharePrompt,
  ].join('\n');

  const raidPct = Math.min(100, Math.round((communityRaid.totalDamage / communityRaid.goalDamage) * 100));

  return (
    <div
      className="inc-interactive inc-scroll"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 50,
        background: 'rgba(2, 6, 23, 0.88)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 12,
      }}
    >
      <div
        className="hero-panel"
        style={{
          width: 'min(96vw, 550px)',
          maxHeight: '92dvh',
          overflowY: 'auto',
          padding: '13px 15px',
          borderColor: result.victory ? '#22d3ee' : '#ef4444',
          display: 'flex',
          flexDirection: 'column',
          gap: 9,
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
          <div>
            <div style={{ fontSize: 10, fontWeight: 800, color: medalBadge.color }}>
              {medalBadge.icon} {medalBadge.label} · {result.recordedAsRanked ? `RANKED #${result.challengeNumber}` : 'PRACTICE'}
            </div>
            <div
              className="comic-title"
              style={{ fontSize: 27, color: result.victory ? '#34d399' : '#fb7185', lineHeight: 1.02 }}
            >
              {result.victory ? theme.savedHeadline : theme.lostHeadline}
            </div>
          </div>
          <div style={{ textAlign: 'right' }}>
            <div style={{ fontSize: 10, color: '#94a3b8', fontWeight: 700 }}>MISSION SCORE</div>
            <div className="comic-title" style={{ fontSize: 32, color: '#facc15', lineHeight: 1 }}>
              {scoreBreakdown.totalScore.toLocaleString()}
            </div>
          </div>
        </div>

        {/* Surviving Heroes, Best Synergy & Bonus Status */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 8,
            padding: '7px 10px',
            background: '#050812',
            borderRadius: 7,
            border: '1px solid #334155',
            flexWrap: 'wrap',
          }}
        >
          <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            {selectedHeroes.map((id) => {
              const h = getHeroPresentation(id);
              const survived = survivingHeroes.includes(id);
              return (
                <div key={id} style={{ textAlign: 'center' }}>
                  <img
                    src={h.portraitPath}
                    alt={h.displayName}
                    style={{
                      width: 34,
                      height: 34,
                      borderRadius: 6,
                      border: `2px solid ${survived ? h.primaryColor : '#475569'}`,
                      background: '#0f172a',
                      opacity: survived ? 1 : 0.45,
                      filter: survived ? 'none' : 'grayscale(1)',
                    }}
                  />
                  <div style={{ fontSize: 8, fontWeight: 700, color: survived ? '#34d399' : '#ef4444' }}>
                    {survived ? h.displayName.split(' ')[0] : 'KO'}
                  </div>
                </div>
              );
            })}
          </div>
          <div style={{ textAlign: 'right', fontSize: 10.5 }}>
            <div>
              Turns: <strong>{result.turns}/{result.maxTurns}</strong> · Squad HP:{' '}
              <strong style={{ color: '#34d399' }}>{result.hpRemaining}</strong>
            </div>
            {bestSynergy && (
              <div style={{ color: '#facc15', fontWeight: 700 }}>
                Best Synergy: ⚡ {bestSynergy}
              </div>
            )}
            <div style={{ color: result.bonusObjectiveMet ? '#34d399' : '#94a3b8' }}>
              Mastery: {result.bonusObjectiveMet ? '✓ Completed (+250)' : 'Missed'}
            </div>
          </div>
        </div>

        {/* Score Breakdown */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '1fr auto',
            gap: '3px 12px',
            fontSize: 11,
            padding: '7px 10px',
            background: '#090f1d',
            borderRadius: 6,
            border: '1px solid #1e293b',
          }}
        >
          <span style={{ color: '#94a3b8' }}>Mission Victory</span>
          <strong style={{ color: '#34d399' }}>+{scoreBreakdown.victoryBonus}</strong>
          <span style={{ color: '#94a3b8' }}>Doctor Doom Damage</span>
          <strong>+{scoreBreakdown.damageScore}</strong>
          <span style={{ color: '#94a3b8' }}>Avengers Survival</span>
          <strong>+{scoreBreakdown.survivalScore}</strong>
          <span style={{ color: '#94a3b8' }}>Synergies, Interrupts &amp; Ultimates</span>
          <strong>+{scoreBreakdown.tacticalScore}</strong>
          <span style={{ color: '#94a3b8' }}>Turn Efficiency</span>
          <strong>+{scoreBreakdown.efficiencyScore}</strong>
          <span style={{ color: '#94a3b8' }}>Mastery Objective</span>
          <strong style={{ color: '#facc15' }}>+{scoreBreakdown.bonusObjectiveScore}</strong>
        </div>

        {/* Community Raid Progress */}
        <div style={{ padding: '7px 10px', background: '#0f172a', borderRadius: 6, border: '1px solid #334155' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10.5, fontWeight: 700, marginBottom: 4 }}>
            <span style={{ color: '#22d3ee' }}>
              COMMUNITY RAID · {communityRaid.participants} {communityRaid.participants === 1 ? 'hero' : 'heroes'}
            </span>
            <span>
              Your Contribution: <strong style={{ color: '#34d399' }}>{communityRaid.userContribution} DMG</strong>
            </span>
          </div>
          <div style={{ height: 6, background: '#020617', borderRadius: 4, overflow: 'hidden' }}>
            <div
              style={{
                width: `${raidPct}%`,
                height: '100%',
                background: communityRaid.communityVictory ? '#10b981' : '#38bdf8',
              }}
            />
          </div>
          <div style={{ fontSize: 9.5, color: '#94a3b8', marginTop: 3, display: 'flex', justifyContent: 'space-between' }}>
            <span>
              {communityRaid.totalDamage.toLocaleString()} / {communityRaid.goalDamage.toLocaleString()} DMG
            </span>
            <span>{communityRaid.communityVictory ? '✓ Community Goal Reached!' : `${raidPct}% Complete`}</span>
          </div>
        </div>

        {/* Wordle-Style Spoiler-Free Battle Report */}
        <div
          style={{
            padding: '8px 10px',
            background: '#050812',
            borderRadius: 6,
            border: '1px solid #334155',
            display: 'flex',
            flexDirection: 'column',
            gap: 6,
          }}
        >
          <pre
            style={{
              margin: 0,
              fontFamily: 'monospace',
              fontSize: 10.5,
              lineHeight: 1.35,
              color: '#e2e8f0',
              whiteSpace: 'pre-wrap',
            }}
          >
            {battleReportText}
          </pre>

          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <button
              type="button"
              className="hero-btn"
              onClick={() => onCopyReport(battleReportText)}
              style={{
                flex: 1,
                padding: '6px 10px',
                fontSize: 10.5,
                background: '#1e293b',
                color: '#22d3ee',
                borderColor: '#22d3ee',
              }}
            >
              📋 Copy Battle Report
            </button>
            {result.recordedAsRanked && !joinedSubreddit && (
              <button
                type="button"
                className="hero-btn"
                onClick={onJoinSubreddit}
                style={{ padding: '6px 10px', fontSize: 10.5, background: '#f59e0b', color: '#020617' }}
              >
                Join Community
              </button>
            )}
          </div>

          {result.recordedAsRanked && (
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              <input
                type="text"
                maxLength={140}
                value={customNote}
                onChange={(e) => setCustomNote(e.target.value)}
                placeholder="Compare strategy in comments (no spoilers)..."
                style={{
                  flex: 1,
                  minWidth: 160,
                  padding: '5px 8px',
                  borderRadius: 4,
                  border: '1px solid #475569',
                  background: '#0f172a',
                  color: '#f8fafc',
                  fontSize: 11,
                }}
              />
              <button
                type="button"
                className="hero-btn"
                disabled={sharingBusy || hasSharedToday}
                onClick={() => onShareResult(customNote)}
                style={{
                  padding: '6px 12px',
                  fontSize: 10.5,
                  background: hasSharedToday ? '#1e293b' : '#10b981',
                  color: hasSharedToday ? '#94a3b8' : '#020617',
                }}
              >
                {hasSharedToday ? 'Commented ✓' : sharingBusy ? 'Posting...' : 'Post to Comments'}
              </button>
            </div>
          )}
        </div>

        {/* Standing & Countdown */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            fontSize: 10.5,
            fontWeight: 700,
            color: '#cbd5e1',
            flexWrap: 'wrap',
            gap: 6,
          }}
        >
          <span>🔥 Streak: {profile.currentStreak} (Best {profile.bestStreak})</span>
          <UtcCountdown prefix="Next Mission" />
        </div>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button
            type="button"
            className="hero-btn"
            onClick={onOpenLeaderboard}
            style={{ flex: 1, padding: '8px 10px', fontSize: 11, background: '#312e81', color: '#e0e7ff' }}
          >
            Leaderboard
          </button>
          <button
            type="button"
            className="hero-btn"
            onClick={onPlayPracticeAgain}
            style={{ flex: 1, padding: '8px 10px', fontSize: 11, background: '#0891b2', color: '#ffffff' }}
          >
            Retry (Practice)
          </button>
          <button
            type="button"
            className="hero-btn"
            onClick={onChangeSquad}
            style={{ flex: 1, padding: '8px 10px', fontSize: 11, background: '#1e293b', color: '#e2e8f0' }}
          >
            Change Team
          </button>
        </div>
      </div>
    </div>
  );
}
