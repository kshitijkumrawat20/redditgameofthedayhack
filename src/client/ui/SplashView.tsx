import type { DailyStateResponse } from '../../shared/api';
import { MISSIONS, RIFT_MODIFIERS } from '../../shared/incursion/catalog';
import {
  getActiveTheme,
  getBossPresentation,
  getHeroPresentation,
  getThemedMissionMeta,
} from '../theme/rosterTheme';
import { UtcCountdown } from './UtcCountdown';

type SplashViewProps = {
  daily: DailyStateResponse;
  onQuickPlayRecommended: () => void;
  onEnterAssembly: () => void;
  onOpenLeaderboard: () => void;
};

export function SplashView({
  daily,
  onQuickPlayRecommended,
  onEnterAssembly,
  onOpenLeaderboard,
}: SplashViewProps) {
  const theme = getActiveTheme();
  const boss = getBossPresentation(daily.encounter.bossId);
  const mission = MISSIONS[daily.encounter.missionId];
  const missionMeta = getThemedMissionMeta(daily.encounter.missionId);
  const phase1Rift = RIFT_MODIFIERS[daily.encounter.phaseRifts[0]];
  const raid = daily.communityRaid;
  const raidPct = Math.min(100, Math.round((raid.totalDamage / raid.goalDamage) * 100));

  return (
    <div
      className="inc-interactive inc-scroll"
      style={{
        flex: 1,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: '12px 14px 16px',
        background:
          'radial-gradient(circle at 50% 25%, rgba(15, 23, 42, 0.16) 0%, rgba(2, 6, 23, 0.82) 100%)',
      }}
    >
      {/* Top Daily Mission & UTC Countdown Pill */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          padding: '4px 12px',
          borderRadius: 999,
          background: 'rgba(15, 23, 42, 0.9)',
          border: '1.5px solid rgba(34, 211, 238, 0.45)',
          fontSize: 10.5,
          fontWeight: 700,
          color: '#e2e8f0',
          flexWrap: 'wrap',
          justifyContent: 'center',
        }}
      >
        <span style={{ color: '#22d3ee' }}>DAY #{daily.encounter.challengeNumber}</span>
        <span>·</span>
        <span>{mission.difficulty.toUpperCase()}</span>
        <span>·</span>
        <span style={{ color: '#fbbf24' }}>🔥 Streak {daily.profile.currentStreak}</span>
        <span className="inc-hide-xs">·</span>
        <span className="inc-hide-xs" style={{ color: '#94a3b8' }}>
          <UtcCountdown prefix="Next" />
        </span>
      </div>

      {/* Center Mission Card & 1-Tap Launch */}
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          textAlign: 'center',
          maxWidth: 560,
          width: '100%',
          gap: 9,
          marginTop: 'auto',
          marginBottom: 8,
        }}
      >
        <div
          style={{
            padding: '10px 16px',
            borderRadius: 12,
            background: 'rgba(5, 8, 18, 0.78)',
            border: '1px solid rgba(56, 189, 248, 0.28)',
            backdropFilter: 'blur(4px)',
            width: '100%',
          }}
        >
          <div
            style={{
              fontSize: 10.5,
              fontWeight: 800,
              letterSpacing: '0.16em',
              color: '#f59e0b',
              textTransform: 'uppercase',
            }}
          >
            MISSION #{daily.encounter.challengeNumber}: {missionMeta.title}
          </div>
          <h1
            className="comic-title"
            style={{
              margin: '3px 0 4px',
              fontSize: 'clamp(30px, 6.8vw, 52px)',
              lineHeight: 0.95,
              background: 'linear-gradient(180deg, #ffffff 0%, #38bdf8 55%, #0284c7 100%)',
              WebkitBackgroundClip: 'text',
              WebkitTextFillColor: 'transparent',
              filter: 'drop-shadow(0 4px 0 #020617)',
            }}
          >
            {theme.title}
          </h1>
          <p style={{ margin: '0 auto', fontSize: 12, color: '#e2e8f0', maxWidth: 460 }}>
            <strong>{missionMeta.primaryObjective}</strong> {missionMeta.briefing}
          </p>
        </div>

        {/* Boss + Community Raid Status Card */}
        <div
          className="hero-panel"
          style={{
            width: '100%',
            padding: '9px 12px',
            borderColor: boss.accentColor,
            display: 'flex',
            flexDirection: 'column',
            gap: 7,
            textAlign: 'left',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <img
              src={boss.portraitPath}
              alt={boss.displayName}
              style={{
                width: 54,
                height: 54,
                borderRadius: 8,
                border: `2px solid ${boss.accentColor}`,
                background: '#020617',
                flexShrink: 0,
              }}
            />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                <span className="comic-title" style={{ fontSize: 20, color: '#f8fafc' }}>
                  {boss.displayName} · <span style={{ fontSize: 13, color: '#34d399' }}>{boss.title}</span>
                </span>
                <span style={{ fontSize: 10.5, fontWeight: 800, color: '#fbbf24' }}>
                  {mission.bossHp} HP · {mission.maxTurns} TURNS MAX
                </span>
              </div>
              <div style={{ fontSize: 10, color: '#cbd5e1' }}>
                Rift: <strong style={{ color: phase1Rift.color }}>{phase1Rift.name}</strong>{' '}
                · <span style={{ color: '#34d399' }}>{mission.bonusObjective}</span>
              </div>
            </div>
          </div>

          {/* Community Raid Bar */}
          <div style={{ borderTop: '1px solid #1e293b', paddingTop: 6 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10, fontWeight: 700, marginBottom: 3 }}>
              <span style={{ color: '#22d3ee' }}>
                COMMUNITY RAID ({raid.participants} {raid.participants === 1 ? 'hero' : 'heroes'})
              </span>
              <span style={{ color: raid.communityVictory ? '#34d399' : '#f8fafc' }}>
                {raid.totalDamage.toLocaleString()} / {raid.goalDamage.toLocaleString()} DMG (
                {raidPct}%)
              </span>
            </div>
            <div style={{ height: 6, background: '#020617', borderRadius: 4, overflow: 'hidden', border: '1px solid #334155' }}>
              <div
                style={{
                  width: `${raidPct}%`,
                  height: '100%',
                  background: raid.communityVictory
                    ? 'linear-gradient(90deg, #10b981, #22d3ee)'
                    : 'linear-gradient(90deg, #06b6d4, #a855f7)',
                }}
              />
            </div>
          </div>
        </div>

        {/* 1-Tap Quick Launch + Customize Team + Ranks */}
        <div style={{ display: 'flex', gap: 8, width: '100%', flexWrap: 'wrap' }}>
          <button
            type="button"
            className="hero-btn"
            onClick={onQuickPlayRecommended}
            style={{
              flex: 2,
              minWidth: 210,
              padding: '11px 16px',
              fontSize: 13.5,
              background: 'linear-gradient(135deg, #f59e0b 0%, #ef4444 100%)',
              color: '#ffffff',
            }}
          >
            ⚡ 1-TAP PLAY ({mission.recommendedTeam.map((id) => getHeroPresentation(id).displayName).join(' + ')}) →
          </button>
          <button
            type="button"
            className="hero-btn"
            onClick={onEnterAssembly}
            style={{
              flex: 1,
              minWidth: 135,
              padding: '11px 12px',
              fontSize: 12,
              background: '#0f172a',
              borderColor: '#22d3ee',
              color: '#22d3ee',
            }}
          >
            FORMATION &amp; TEAM
          </button>
          <button
            type="button"
            className="hero-btn"
            onClick={onOpenLeaderboard}
            style={{
              minWidth: 96,
              padding: '11px 12px',
              fontSize: 12,
              background: '#1e293b',
              color: '#e2e8f0',
            }}
          >
            RANKS ({daily.totalDailyPlayers})
          </button>
        </div>
      </div>

      {/* Bottom Profile Summary */}
      <div
        style={{
          display: 'flex',
          gap: 14,
          fontSize: 11,
          fontWeight: 700,
          color: '#94a3b8',
          flexWrap: 'wrap',
          justifyContent: 'center',
        }}
      >
        <span>🥇 {daily.profile.goldMedals}</span>
        <span>🥈 {daily.profile.silverMedals}</span>
        <span>🥉 {daily.profile.bronzeMedals}</span>
        <span>⭐ Best: {daily.profile.bestScore.toLocaleString()}</span>
        <span>
          {daily.rankedAttemptUsed
            ? '✓ Ranked Complete (Practice Open)'
            : daily.isSignedIn
              ? '⚡ Ranked Attempt Ready'
              : 'Practice Mode (Guest)'}
        </span>
      </div>
    </div>
  );
}
