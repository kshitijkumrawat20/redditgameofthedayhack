import type { DailyStateResponse } from '../../shared/api';
import {
  CARDS,
  getTeamSynergies,
  HEROES,
  MISSIONS,
  RIFT_MODIFIERS,
  SYNERGY_IDS,
  ULTIMATES,
} from '../../shared/incursion/catalog';
import type { HeroId, RunMode } from '../../shared/incursion/types';
import {
  getBossPresentation,
  getCardArtPath,
  getCardTierStyle,
  getHeroPresentation,
  getThemedCardTitle,
  getThemedMissionMeta,
  getThemedSynergyName,
  HERO_DISPLAY_ORDER,
} from '../theme/rosterTheme';
import { UtcCountdown } from './UtcCountdown';

type BriefingViewProps = {
  daily: DailyStateResponse;
  selectedHeroes: HeroId[];
  mode: RunMode;
  onSelectMode: (mode: RunMode) => void;
  onToggleHero: (heroId: HeroId) => void;
  onSwapFormation: (slotA: number, slotB: number) => void;
  onUseRecommended: () => void;
  onDeploy: () => void;
  onOpenLeaderboard: () => void;
  onShareRanked: () => void;
  sharingBusy: boolean;
  hasSharedToday: boolean;
  inspectedHero: HeroId | null;
  onInspectHero: (heroId: HeroId | null) => void;
};

const SLOT_META = [
  { label: 'FRONTLINE', perk: '-20% DMG Taken', color: '#38bdf8' },
  { label: 'MIDDLE', perk: '+2 DMG & +Ult', color: '#f59e0b' },
  { label: 'SUPPORT', perk: '+2 Shield / Heal', color: '#a855f7' },
] as const;

export function BriefingView({
  daily,
  selectedHeroes,
  mode,
  onSelectMode,
  onToggleHero,
  onSwapFormation,
  onUseRecommended,
  onDeploy,
  onOpenLeaderboard,
  onShareRanked,
  sharingBusy,
  hasSharedToday,
  inspectedHero,
  onInspectHero,
}: BriefingViewProps) {
  const { encounter, rankedAttemptUsed, rankedResult, profile, communityRaid } = daily;
  const boss = getBossPresentation(encounter.bossId);
  const mission = MISSIONS[encounter.missionId];
  const missionMeta = getThemedMissionMeta(encounter.missionId);
  const unlockedSynergies = getTeamSynergies(selectedHeroes);
  const inspectedStats = inspectedHero ? HEROES[inspectedHero] : null;
  const inspectedTheme = inspectedHero ? getHeroPresentation(inspectedHero) : null;
  const inspectedUlt = inspectedHero ? ULTIMATES[inspectedHero] : null;

  const conditionBadges: string[] = [`${mission.maxTurns} Turns Max`, `${mission.baseEnergy} Energy/Turn`];
  if (mission.turn1BonusEnergy > 0) conditionBadges.push(`+${mission.turn1BonusEnergy} Turn 1 ⚡`);
  if (mission.startingHpRatio < 1) conditionBadges.push(`${Math.round(mission.startingHpRatio * 100)}% Start HP`);
  if (mission.bossOpeningShield > 0) conditionBadges.push(`Doom +${mission.bossOpeningShield} Shield`);
  if (mission.synergyMultiplier > 1) {
    conditionBadges.push(`+${Math.round((mission.synergyMultiplier - 1) * 100)}% Synergy Power`);
  }
  if (mission.vipSlotIndex !== null) conditionBadges.push('Protect Frontline Beacon');

  return (
    <div
      className="inc-interactive inc-scroll"
      style={{
        flex: 1,
        display: 'flex',
        flexDirection: 'column',
        gap: 9,
        padding: '8px 12px 12px',
        maxWidth: 980,
        width: '100%',
        margin: '0 auto',
      }}
    >
      {/* Top Mission Dossier + Rift Sequence */}
      <div
        className="hero-panel dossier-grid"
        style={{ padding: '10px 12px', borderColor: boss.accentColor }}
      >
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', minWidth: 0 }}>
          <img
            src={boss.portraitPath}
            alt={boss.displayName}
            style={{
              width: 58,
              height: 58,
              borderRadius: 8,
              border: `2px solid ${boss.accentColor}`,
              background: '#050812',
              flexShrink: 0,
            }}
          />
          <div style={{ minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
              <span
                style={{
                  background: boss.accentColor,
                  color: '#020617',
                  fontWeight: 800,
                  fontSize: 9,
                  padding: '2px 6px',
                  borderRadius: 4,
                }}
              >
                DAY #{encounter.challengeNumber} · {mission.difficulty.toUpperCase()}
              </span>
              <span style={{ fontSize: 10, color: '#cbd5e1', fontWeight: 700 }}>
                {mission.bossHp} HP · <UtcCountdown prefix="Reset" />
              </span>
            </div>
            <div className="comic-title" style={{ fontSize: 'clamp(19px, 3.4vw, 24px)', color: '#f8fafc' }}>
              {missionMeta.title} — vs {boss.displayName}
            </div>
            <div style={{ fontSize: 10.5, color: '#e2e8f0', lineHeight: 1.3 }}>
              <strong>Objective:</strong> {missionMeta.primaryObjective}{' '}
              <span style={{ color: '#34d399' }}>{mission.bonusObjective}</span>
            </div>
            <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', marginTop: 4 }}>
              {conditionBadges.map((b) => (
                <span
                  key={b}
                  style={{
                    fontSize: 9,
                    fontWeight: 700,
                    padding: '1px 6px',
                    borderRadius: 4,
                    background: '#0f172a',
                    border: '1px solid #334155',
                    color: '#22d3ee',
                  }}
                >
                  {b}
                </span>
              ))}
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 4 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 9, fontWeight: 800, color: '#22d3ee' }}>
            <span>DOOM PHASES &amp; RIFTS</span>
            <span>
              RAID: {communityRaid.totalDamage}/{communityRaid.goalDamage} DMG ({communityRaid.participants})
            </span>
          </div>
          {encounter.phaseRifts.map((riftId, idx) => {
            const rift = RIFT_MODIFIERS[riftId];
            return (
              <div
                key={`${riftId}-${idx}`}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 6,
                  fontSize: 9.5,
                  padding: '3px 7px',
                  background: 'rgba(2, 6, 23, 0.72)',
                  borderLeft: `3px solid ${rift.color}`,
                  borderRadius: 4,
                }}
              >
                <span style={{ fontWeight: 700, color: '#f8fafc' }}>
                  {boss.phaseTitles[idx] ?? `Phase ${idx + 1}`} · {rift.name}
                </span>
                <span style={{ color: rift.color, fontSize: 9, fontWeight: 700 }}>
                  {rift.badge}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Mode Switcher & Stats */}
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
          <button
            type="button"
            className="hero-btn"
            disabled={rankedAttemptUsed || !daily.isSignedIn}
            onClick={() => onSelectMode('ranked')}
            style={{
              padding: '6px 11px',
              fontSize: 11,
              background: mode === 'ranked' ? '#f59e0b' : '#1e293b',
              color: mode === 'ranked' ? '#020617' : '#cbd5e1',
            }}
          >
            {rankedAttemptUsed ? 'Ranked Used' : 'Ranked Daily'}
          </button>
          <button
            type="button"
            className="hero-btn"
            onClick={() => onSelectMode('practice')}
            style={{
              padding: '6px 11px',
              fontSize: 11,
              background: mode === 'practice' ? '#22d3ee' : '#1e293b',
              color: mode === 'practice' ? '#020617' : '#cbd5e1',
            }}
          >
            Practice
          </button>
          <button
            type="button"
            className="hero-btn"
            onClick={onUseRecommended}
            style={{
              padding: '6px 10px',
              fontSize: 10.5,
              background: '#0f172a',
              borderColor: '#10b981',
              color: '#34d399',
            }}
          >
            ⚡ Recommended Squad
          </button>
          <button
            type="button"
            className="hero-btn"
            onClick={onOpenLeaderboard}
            style={{
              padding: '6px 11px',
              fontSize: 11,
              background: '#312e81',
              color: '#e0e7ff',
            }}
          >
            Ranks ({daily.totalDailyPlayers})
          </button>
        </div>

        <div className="hero-panel" style={{ padding: '5px 10px', display: 'flex', gap: 10, fontSize: 11, fontWeight: 700 }}>
          <span>🔥 {profile.currentStreak}</span>
          <span>🥇 {profile.goldMedals}</span>
          <span>⭐ {profile.bestScore.toLocaleString()}</span>
        </div>
      </div>

      {/* Ranked Result Summary if already played today */}
      {rankedAttemptUsed && rankedResult && (
        <div
          className="hero-panel"
          style={{
            padding: '7px 12px',
            borderColor: rankedResult.victory ? '#10b981' : '#f59e0b',
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 8,
          }}
        >
          <div style={{ fontSize: 11 }}>
            <strong style={{ color: rankedResult.victory ? '#34d399' : '#fbbf24' }}>
              RANKED #{rankedResult.challengeNumber}: {rankedResult.victory ? 'VICTORY' : 'DEFEAT'}
            </strong>{' '}
            · Score <strong>{rankedResult.score.toLocaleString()}</strong> ·{' '}
            {rankedResult.turns}/{rankedResult.maxTurns} Turns
            {daily.userRank ? ` · Rank #${daily.userRank}` : ''}
          </div>
          <button
            type="button"
            className="hero-btn"
            disabled={sharingBusy || hasSharedToday}
            onClick={onShareRanked}
            style={{
              padding: '4px 10px',
              fontSize: 10,
              background: hasSharedToday ? '#1e293b' : '#10b981',
              color: hasSharedToday ? '#94a3b8' : '#020617',
            }}
          >
            {hasSharedToday ? 'Shared ✓' : sharingBusy ? 'Posting...' : 'Comment Report'}
          </button>
        </div>
      )}

      {/* Tactical Formation Slots + Discovered Team-Up Synergies */}
      <div
        className="hero-panel"
        style={{
          padding: '8px 10px',
          display: 'flex',
          flexDirection: 'column',
          gap: 7,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', flex: 1 }}>
            <span style={{ fontSize: 10, fontWeight: 800, color: '#22d3ee' }}>
              FORMATION ({selectedHeroes.length}/3):
            </span>
            {[0, 1, 2].map((slotIdx) => {
              const heroId = selectedHeroes[slotIdx];
              const slotMeta = SLOT_META[slotIdx]!;
              const isVipSlot = mission.vipSlotIndex === slotIdx;
              return (
                <div key={slotIdx} style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                  {!heroId ? (
                    <div
                      style={{
                        padding: '4px 10px',
                        borderRadius: 6,
                        border: `1.5px dashed ${slotMeta.color}`,
                        fontSize: 10,
                        color: '#94a3b8',
                      }}
                    >
                      {slotMeta.label} ({slotMeta.perk})
                    </div>
                  ) : (
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 6,
                        padding: '3px 7px 3px 4px',
                        borderRadius: 6,
                        background: '#0f172a',
                        border: `1.5px solid ${isVipSlot ? '#facc15' : slotMeta.color}`,
                      }}
                    >
                      <img
                        src={getHeroPresentation(heroId).portraitPath}
                        alt={getHeroPresentation(heroId).displayName}
                        onClick={() => onToggleHero(heroId)}
                        title="Click to remove hero"
                        style={{ width: 26, height: 26, borderRadius: 4, objectFit: 'cover', cursor: 'pointer' }}
                      />
                      <div onClick={() => onToggleHero(heroId)} style={{ cursor: 'pointer', lineHeight: 1.1 }}>
                        <div style={{ fontSize: 8.5, fontWeight: 800, color: isVipSlot ? '#facc15' : slotMeta.color }}>
                          {isVipSlot ? '★ VIP ' : ''}
                          {slotMeta.label} · {slotMeta.perk}
                        </div>
                        <div style={{ fontSize: 11, fontWeight: 700, color: '#f8fafc' }}>
                          {getHeroPresentation(heroId).displayName}
                        </div>
                      </div>
                      {slotIdx < 2 && selectedHeroes[slotIdx + 1] && (
                        <button
                          type="button"
                          onClick={() => onSwapFormation(slotIdx, slotIdx + 1)}
                          title="Swap formation slot"
                          style={{
                            padding: '2px 5px',
                            fontSize: 10,
                            fontWeight: 800,
                            background: '#1e293b',
                            border: '1px solid #475569',
                            borderRadius: 4,
                            color: '#22d3ee',
                            cursor: 'pointer',
                          }}
                        >
                          ⇄
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <button
            type="button"
            className="hero-btn"
            disabled={selectedHeroes.length !== 3}
            onClick={onDeploy}
            style={{
              padding: '9px 18px',
              fontSize: 13,
              background:
                selectedHeroes.length === 3
                  ? 'linear-gradient(135deg, #f59e0b 0%, #ef4444 100%)'
                  : '#334155',
              color: '#ffffff',
            }}
          >
            DEPLOY {mode === 'ranked' ? 'RANKED' : 'PRACTICE'} →
          </button>
        </div>

        {/* Discovered Team-Up Synergies */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', borderTop: '1px solid #1e293b', paddingTop: 6 }}>
          <span style={{ fontSize: 9.5, fontWeight: 800, color: '#facc15' }}>
            TEAM-UP SYNERGIES ({unlockedSynergies.length}/{SYNERGY_IDS.length}):
          </span>
          {unlockedSynergies.length === 0 ? (
            <span style={{ fontSize: 10, color: '#94a3b8' }}>
              Pair matching Avengers (e.g. Iron Man + Thor, Cap + Hulk, Strange + Scarlet Witch) to trigger Team-Ups!
            </span>
          ) : (
            unlockedSynergies.map((syn) => (
              <span
                key={syn.id}
                title={syn.description}
                style={{
                  fontSize: 9.5,
                  fontWeight: 700,
                  padding: '2px 7px',
                  borderRadius: 4,
                  background: `${syn.color}22`,
                  border: `1px solid ${syn.color}`,
                  color: '#f8fafc',
                }}
              >
                ⚡ <strong style={{ color: syn.color }}>{getThemedSynergyName(syn.id, syn.name)}</strong> ({syn.tag}) — {syn.description}
              </span>
            ))
          )}
        </div>
      </div>

      {/* 6 Marvel Hero Roster Cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 8 }}>
        {HERO_DISPLAY_ORDER.map((heroId) => {
          const stats = HEROES[heroId];
          const theme = getHeroPresentation(heroId);
          const isSelected = selectedHeroes.includes(heroId);
          const slotIndex = selectedHeroes.indexOf(heroId);

          return (
            <div
              key={heroId}
              className="hero-panel"
              onClick={() => onToggleHero(heroId)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onToggleHero(heroId);
                }
              }}
              style={{
                padding: '8px 10px',
                cursor: 'pointer',
                borderColor: isSelected ? theme.primaryColor : 'rgba(148, 163, 184, 0.22)',
                background: isSelected
                  ? `linear-gradient(135deg, ${theme.primaryColor}22 0%, rgba(9, 14, 28, 0.96) 100%)`
                  : undefined,
                boxShadow: isSelected ? `0 0 16px ${theme.primaryColor}44` : undefined,
                display: 'flex',
                gap: 10,
                alignItems: 'center',
              }}
            >
              <div
                style={{
                  position: 'relative',
                  width: 60,
                  height: 76,
                  borderRadius: 8,
                  border: `2px solid ${theme.primaryColor}`,
                  background: `radial-gradient(circle at 50% 35%, ${theme.primaryColor}44 0%, #020617 90%)`,
                  overflow: 'hidden',
                  flexShrink: 0,
                }}
              >
                <img
                  src={theme.portraitPath}
                  alt={theme.displayName}
                  style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                />
                <span
                  style={{
                    position: 'absolute',
                    bottom: 2,
                    right: 2,
                    fontSize: 9,
                    fontWeight: 800,
                    padding: '1px 4px',
                    borderRadius: 3,
                    background: '#020617cc',
                    color: '#34d399',
                  }}
                >
                  {Math.round(stats.maxHp * mission.startingHpRatio)}HP
                </span>
              </div>

              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 4 }}>
                  <span
                    style={{
                      fontSize: 8,
                      fontWeight: 800,
                      padding: '1px 5px',
                      borderRadius: 3,
                      background: theme.primaryColor,
                      color: '#ffffff',
                    }}
                  >
                    {theme.archetypeTag}
                  </span>
                  <span style={{ fontSize: 9.5, fontWeight: 800, color: isSelected ? '#34d399' : '#94a3b8' }}>
                    {isSelected
                      ? `✓ ${SLOT_META[slotIndex]?.label ?? 'READY'}`
                      : `Best: ${stats.bestPosition.toUpperCase()}`}
                  </span>
                </div>
                <div className="comic-title" style={{ fontSize: 18, color: '#f8fafc', marginTop: 2 }}>
                  {theme.displayName}
                </div>
                <div style={{ fontSize: 10, color: '#facc15', fontWeight: 700 }}>
                  Ult: {theme.ultimateName}
                </div>
                <div style={{ fontSize: 9.5, color: '#cbd5e1', lineHeight: 1.25, marginTop: 1 }}>
                  <strong>{stats.passiveName}:</strong> {stats.passiveDescription}
                </div>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onInspectHero(inspectedHero === heroId ? null : heroId);
                  }}
                  style={{
                    marginTop: 4,
                    background: 'rgba(15, 23, 42, 0.9)',
                    border: '1px solid #475569',
                    color: '#cbd5e1',
                    fontSize: 9,
                    fontWeight: 700,
                    padding: '2px 7px',
                    borderRadius: 4,
                    cursor: 'pointer',
                  }}
                >
                  {inspectedHero === heroId ? 'Hide Abilities' : 'Inspect Kit & Ultimate'}
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {inspectedStats && inspectedTheme && inspectedUlt && (
        <div className="hero-panel" style={{ padding: '10px 12px', borderColor: inspectedTheme.primaryColor }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
            <strong style={{ fontSize: 12, color: inspectedTheme.primaryColor }}>
              {inspectedTheme.displayName} — ABILITY KIT &amp; ULTIMATE
            </strong>
            <button
              type="button"
              onClick={() => onInspectHero(null)}
              style={{ background: 'transparent', border: 'none', color: '#94a3b8', fontWeight: 800, cursor: 'pointer' }}
            >
              ✕
            </button>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))', gap: 8 }}>
            {inspectedStats.cardIds.map((cid) => {
              const c = CARDS[cid];
              if (!c) return null;
              const tier = getCardTierStyle(c);
              return (
                <div
                  key={cid}
                  style={{
                    borderRadius: 8,
                    overflow: 'hidden',
                    border: `1.5px solid ${tier.frameColor}`,
                    background: '#050812',
                  }}
                >
                  <div style={{ position: 'relative', height: 60 }}>
                    <img src={getCardArtPath(c.id)} alt={getThemedCardTitle(c)} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                    <span
                      style={{
                        position: 'absolute',
                        top: 4,
                        right: 4,
                        padding: '1px 6px',
                        borderRadius: 99,
                        background: '#020617dd',
                        border: '1px solid #22d3ee',
                        color: '#22d3ee',
                        fontSize: 10,
                        fontWeight: 800,
                      }}
                    >
                      {c.cost}⚡
                    </span>
                  </div>
                  <div style={{ padding: '5px 7px' }}>
                    <div style={{ fontSize: 11, fontWeight: 700, color: '#f8fafc' }}>{getThemedCardTitle(c)}</div>
                    <div style={{ fontSize: 9.5, color: '#94a3b8', marginTop: 2 }}>{c.summary}</div>
                  </div>
                </div>
              );
            })}
            <div
              style={{
                borderRadius: 8,
                overflow: 'hidden',
                border: '1.5px solid #facc15',
                background: 'linear-gradient(135deg, rgba(245, 158, 11, 0.16), #050812)',
              }}
            >
              <div style={{ position: 'relative', height: 60 }}>
                <img src={getCardArtPath(inspectedUlt.id)} alt={inspectedTheme.ultimateName} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                <span
                  style={{
                    position: 'absolute',
                    top: 4,
                    right: 4,
                    padding: '1px 6px',
                    borderRadius: 99,
                    background: '#f59e0b',
                    color: '#020617',
                    fontSize: 9,
                    fontWeight: 800,
                  }}
                >
                  ULT 100%
                </span>
              </div>
              <div style={{ padding: '5px 7px' }}>
                <div style={{ fontSize: 11, fontWeight: 700, color: '#facc15' }}>{inspectedTheme.ultimateName}</div>
                <div style={{ fontSize: 9.5, color: '#e2e8f0', marginTop: 2 }}>{inspectedUlt.summary}</div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
