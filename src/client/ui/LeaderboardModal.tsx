import { useEffect, useState } from 'react';
import type { DailyLeaderboardResponse } from '../../shared/api';
import { getHeroPresentation } from '../theme/rosterTheme';

type LeaderboardModalProps = {
  dateKey: string;
  currentUsername: string;
  onClose: () => void;
};

export function LeaderboardModal({ dateKey, currentUsername, onClose }: LeaderboardModalProps) {
  const [data, setData] = useState<DailyLeaderboardResponse | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    fetch(`/api/daily/leaderboard?dateKey=${encodeURIComponent(dateKey)}`)
      .then((res) => res.json())
      .then((payload: DailyLeaderboardResponse) => {
        if (payload.status === 'success') setData(payload);
        else setError(true);
      })
      .catch(() => setError(true));
  }, [dateKey]);

  return (
    <div
      className="inc-interactive"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 60,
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
          width: 'min(96vw, 560px)',
          maxHeight: '88dvh',
          display: 'flex',
          flexDirection: 'column',
          padding: '12px 14px',
          borderColor: '#22d3ee',
          gap: 10,
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <div style={{ fontSize: 10, color: '#22d3ee', fontWeight: 700 }}>
              DAILY UTC LEADERBOARD // {dateKey}
            </div>
            <div className="comic-title" style={{ fontSize: 25, color: '#f8fafc' }}>
              BATTLEWORLD LEADERBOARD
            </div>
          </div>
          <button
            type="button"
            className="hero-btn"
            onClick={onClose}
            style={{
              padding: '4px 10px',
              fontSize: 13,
              background: '#ef4444',
              color: '#ffffff',
            }}
          >
            ✕
          </button>
        </div>

        <div
          className="inc-scroll"
          style={{
            flex: 1,
            display: 'flex',
            flexDirection: 'column',
            gap: 6,
            maxHeight: '55dvh',
          }}
        >
          {!data && !error && (
            <div style={{ padding: 20, textAlign: 'center', color: '#94a3b8', fontSize: 12 }}>
              Loading daily rankings...
            </div>
          )}
          {error && (
            <div style={{ padding: 20, textAlign: 'center', color: '#fca5a5', fontSize: 12 }}>
              Failed to load leaderboard.
            </div>
          )}
          {data && data.leaderboard.length === 0 && (
            <div style={{ padding: 20, textAlign: 'center', color: '#94a3b8', fontSize: 12 }}>
              No ranked submissions yet for {dateKey}. Set the first score today!
            </div>
          )}
          {data &&
            data.leaderboard.map((entry) => {
              const isSelf = entry.username === currentUsername;
              const medalIcon =
                entry.medal === 'gold'
                  ? '🥇'
                  : entry.medal === 'silver'
                    ? '🥈'
                    : entry.medal === 'bronze'
                      ? '🥉'
                      : '';
              return (
                <div
                  key={`${entry.rank}-${entry.username}`}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 10,
                    padding: '7px 10px',
                    borderRadius: 6,
                    background: isSelf ? '#172554' : '#0f172a',
                    border: `1px solid ${isSelf ? '#22d3ee' : '#1e293b'}`,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                    <span
                      style={{
                        width: 26,
                        height: 26,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        borderRadius: 5,
                        background:
                          entry.rank === 1
                            ? '#f59e0b'
                            : entry.rank === 2
                              ? '#22d3ee'
                              : entry.rank === 3
                                ? '#a855f7'
                                : '#1e293b',
                        color: entry.rank <= 3 ? '#020617' : '#cbd5e1',
                        fontWeight: 800,
                        fontSize: 12,
                        flexShrink: 0,
                      }}
                    >
                      #{entry.rank}
                    </span>
                    <div style={{ display: 'flex', gap: 3, flexShrink: 0 }}>
                      {entry.heroes.map((h) => {
                        const heroTheme = getHeroPresentation(h);
                        return (
                          <img
                            key={h}
                            src={heroTheme.portraitPath}
                            alt={heroTheme.displayName}
                            style={{
                              width: 22,
                              height: 22,
                              borderRadius: 4,
                              border: `1px solid ${heroTheme.primaryColor}`,
                              background: '#020617',
                            }}
                          />
                        );
                      })}
                    </div>
                    <div style={{ minWidth: 0 }}>
                      <div
                        style={{
                          fontSize: 12,
                          fontWeight: 700,
                          color: '#f8fafc',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {medalIcon ? `${medalIcon} ` : ''}u/{entry.username}
                      </div>
                      <div style={{ fontSize: 10, color: '#94a3b8' }}>
                        {entry.victory ? 'WIN' : 'LOSS'} · {entry.turns} turns · {entry.hpRemaining} HP
                      </div>
                    </div>
                  </div>
                  <div style={{ textAlign: 'right', flexShrink: 0 }}>
                    <div style={{ fontSize: 14, fontWeight: 800, color: '#facc15' }}>
                      {entry.score.toLocaleString()}
                    </div>
                  </div>
                </div>
              );
            })}
        </div>

        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            fontSize: 11,
            color: '#94a3b8',
            borderTop: '1px solid #1e293b',
            paddingTop: 6,
          }}
        >
          <span>Total Ranked Commanders: {data?.totalDailyPlayers ?? 0}</span>
          <span>Your Rank: {data?.userRank ? `#${data.userRank}` : 'Unranked'}</span>
        </div>
      </div>
    </div>
  );
}
