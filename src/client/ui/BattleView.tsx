import { useState } from 'react';
import {
  CARDS,
  MISSIONS,
  RIFT_MODIFIERS,
  SYNERGIES,
  SYNERGY_IDS,
  ULTIMATES,
} from '../../shared/incursion/catalog';
import {
  findReadySynergyForHero,
  getDimensionalStability,
  getEffectiveCardCost,
  predictCardOutput,
} from '../../shared/incursion/engine';
import type { BattleState, HeroBattleState, HeroId } from '../../shared/incursion/types';
import {
  getBossPresentation,
  getCardArtPath,
  getCardTierStyle,
  getHeroPresentation,
  getThemedCardTitle,
  getThemedMissionMeta,
  getThemedSynergyName,
} from '../theme/rosterTheme';

type BattleViewProps = {
  battle: BattleState;
  onPlayCard: (instanceId: string) => void;
  onUseUltimate: (heroId: HeroId) => void;
  onReposition: (slotA: number, slotB: number) => void;
  onEndTurn: () => void;
  onAbortToBriefing: () => void;
  submitting: boolean;
};

function findHandSynergyPartner(battle: BattleState, heroId: HeroId): string | null {
  for (const synId of SYNERGY_IDS) {
    if (battle.synergiesTriggeredThisTurn.includes(synId)) continue;
    const syn = SYNERGIES[synId];
    const [a, b] = syn.heroes;
    if (a === heroId && battle.hand.some((c) => c.heroId === b)) {
      return `${getThemedSynergyName(syn.id, syn.name)} w/ ${getHeroPresentation(b).displayName.split(' ')[0]}`;
    }
    if (b === heroId && battle.hand.some((c) => c.heroId === a)) {
      return `${getThemedSynergyName(syn.id, syn.name)} w/ ${getHeroPresentation(a).displayName.split(' ')[0]}`;
    }
  }
  return null;
}

function getTargetedSlotIndices(battle: BattleState): number[] {
  if (battle.bossIntent.damage <= 0) return [];
  const livingIndices = battle.heroes.map((h, i) => (h.alive ? i : -1)).filter((i) => i >= 0);
  if (livingIndices.length === 0) return [];

  if (battle.bossIntent.target === 'all_heroes') return livingIndices;
  if (battle.bossIntent.target === 'front_and_mid') {
    const fm = [0, 1].filter((i) => battle.heroes[i]?.alive);
    return fm.length > 0 ? fm : [livingIndices[0]!];
  }
  if (battle.tauntHeroId) {
    const tIdx = battle.heroes.findIndex((h) => h.id === battle.tauntHeroId && h.alive);
    if (tIdx >= 0) return [tIdx];
  }
  if (battle.bossIntent.target === 'lowest_hp') {
    const minIdx = livingIndices.reduce(
      (best, curr) => ((battle.heroes[curr]?.hp ?? 999) < (battle.heroes[best]?.hp ?? 999) ? curr : best),
      livingIndices[0]!
    );
    return [minIdx];
  }
  if (battle.bossIntent.target === 'highest_hp') {
    const maxIdx = livingIndices.reduce(
      (best, curr) => ((battle.heroes[curr]?.hp ?? 0) > (battle.heroes[best]?.hp ?? 0) ? curr : best),
      livingIndices[0]!
    );
    return [maxIdx];
  }
  if (battle.bossIntent.target === 'support') {
    return [battle.heroes[2]?.alive ? 2 : livingIndices[livingIndices.length - 1]!];
  }
  return [livingIndices[0]!];
}

const POS_SHORT: Record<HeroBattleState['position'], { label: string; color: string }> = {
  frontline: { label: 'FRONT', color: '#38bdf8' },
  middle: { label: 'MID', color: '#f59e0b' },
  support: { label: 'SUP', color: '#a855f7' },
};

export function BattleView({
  battle,
  onPlayCard,
  onUseUltimate,
  onReposition,
  onEndTurn,
  onAbortToBriefing,
  submitting,
}: BattleViewProps) {
  const [showFullLog, setShowFullLog] = useState(false);
  const [swapSlotA, setSwapSlotA] = useState<number | null>(null);
  const [swapMode, setSwapMode] = useState(false);

  const boss = getBossPresentation(battle.bossId);
  const rift = RIFT_MODIFIERS[battle.activeRift];
  const missionMeta = getThemedMissionMeta(battle.missionId);
  const mission = MISSIONS[battle.missionId];
  const bossHpPct = Math.max(0, Math.min(100, (battle.bossHp / battle.bossMaxHp) * 100));
  const stability = getDimensionalStability(battle);
  const turnsLeft = Math.max(0, battle.maxTurns - battle.turn + 1);
  const stabilityColor = stability <= 34 ? '#ef4444' : stability <= 60 ? '#f59e0b' : '#22d3ee';
  const targetedSlots = getTargetedSlotIndices(battle);

  const effectiveBossDmg = (() => {
    let dmg = battle.bossIntent.damage;
    if (battle.activeRift === 'chrono_acceleration') dmg += 2;
    if (battle.bossStatuses.weak > 0) dmg = Math.round(dmg * 0.75);
    const reduction = Math.min(80, battle.parryPercent + battle.bossDamageReductionPercent);
    if (reduction > 0) dmg = Math.round(dmg * (1 - reduction / 100));
    return dmg;
  })();

  const intentDisplayName = boss.intentNames[battle.bossIntent.id] ?? battle.bossIntent.name;
  const phaseTitle = boss.phaseTitles[battle.bossPhase - 1] ?? `Phase ${battle.bossPhase}`;
  const latestLog = battle.log[battle.log.length - 1];

  const handleSlotSwapClick = (slotIdx: number): void => {
    if (!swapMode || battle.repositionUsedThisTurn || battle.status !== 'active') return;
    if (swapSlotA === null) {
      setSwapSlotA(slotIdx);
      return;
    }
    if (swapSlotA === slotIdx) {
      setSwapSlotA(null);
      return;
    }
    onReposition(swapSlotA, slotIdx);
    setSwapSlotA(null);
    setSwapMode(false);
  };

  return (
    <div
      style={{
        flex: 1,
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        padding: '6px 10px 8px',
        pointerEvents: 'none',
        maxWidth: 1040,
        width: '100%',
        margin: '0 auto',
      }}
    >
      {/* Top Cinematic Doctor Doom HUD, Stability Countdown & Active Phase Rift */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 4, pointerEvents: 'none' }}>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1.35fr)',
            gap: 8,
            pointerEvents: 'none',
          }}
        >
          {/* Incursion Countdown + Phase Rift */}
          <div
            className="hero-panel inc-interactive"
            style={{
              padding: '6px 9px',
              borderColor: stability <= 34 ? '#ef4444' : rift.color,
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'center',
              gap: 2,
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 4, flexWrap: 'wrap' }}>
              <span style={{ fontSize: 9, fontWeight: 800, color: stabilityColor }}>
                ⏳ {turnsLeft} {turnsLeft === 1 ? 'TURN' : 'TURNS'} · STABILITY {stability}%
              </span>
              <span style={{ fontSize: 8.5, color: '#e2e8f0', fontWeight: 700 }}>
                {missionMeta.title}
              </span>
            </div>
            <div style={{ height: 4, background: '#020617', borderRadius: 2, overflow: 'hidden' }}>
              <div
                style={{
                  width: `${stability}%`,
                  height: '100%',
                  background: stabilityColor,
                  transition: 'width 0.25s ease',
                }}
              />
            </div>
            <div style={{ fontSize: 10.5, fontWeight: 700, color: rift.color }}>
              {battle.chaosBlessingActive ? '⚡ CHAOS WARP (+4 ATK / -1⚡) · ' : ''}
              {rift.name}
            </div>
            <div style={{ fontSize: 9, color: '#cbd5e1', lineHeight: 1.2 }}>{rift.ruleText}</div>
          </div>

          {/* Doctor Doom Portrait, Health, Phase & Telegraphed Intent */}
          <div
            className={`hero-panel inc-interactive ${battle.bossIntent.counterable ? 'threat-pulse' : ''}`}
            style={{
              padding: '6px 9px',
              borderColor: boss.accentColor,
              display: 'flex',
              alignItems: 'center',
              gap: 8,
            }}
          >
            <img
              src={boss.portraitPath}
              alt={boss.displayName}
              style={{
                width: 44,
                height: 44,
                borderRadius: 6,
                border: `2px solid ${boss.accentColor}`,
                background: '#020617',
                flexShrink: 0,
              }}
            />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                <span className="comic-title" style={{ fontSize: 16, color: '#f8fafc', whiteSpace: 'nowrap' }}>
                  {boss.displayName}
                </span>
                <span style={{ fontSize: 11, fontWeight: 800, color: '#f8fafc', flexShrink: 0 }}>
                  {battle.bossHp}/{battle.bossMaxHp}
                  {battle.bossShield > 0 && (
                    <span style={{ color: '#38bdf8', marginLeft: 5 }}>🛡 {battle.bossShield}</span>
                  )}
                </span>
              </div>
              <div style={{ fontSize: 9, fontWeight: 700, color: '#c084fc', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {phaseTitle}
              </div>

              <div
                style={{
                  height: 7,
                  background: '#020617',
                  border: '1px solid #334155',
                  borderRadius: 4,
                  overflow: 'hidden',
                  position: 'relative',
                  marginTop: 2,
                }}
              >
                <div
                  style={{
                    width: `${bossHpPct}%`,
                    height: '100%',
                    background: `linear-gradient(90deg, ${boss.accentColor}, #ef4444)`,
                    transition: 'width 0.25s ease',
                  }}
                />
                <div style={{ position: 'absolute', left: '33.3%', top: 0, bottom: 0, width: 1, background: '#ffffff88' }} />
                <div style={{ position: 'absolute', left: '66.6%', top: 0, bottom: 0, width: 1, background: '#ffffff88' }} />
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 4, marginTop: 3, flexWrap: 'wrap' }}>
                <span style={{ fontSize: 9.5, color: battle.bossIntentInterrupted ? '#86efac' : '#fca5a5', fontWeight: 700 }}>
                  {battle.bossIntentInterrupted ? '✓ INTERRUPTED · ' : '⚠ '}
                  {intentDisplayName}: {effectiveBossDmg} DMG
                  {battle.bossIntent.shieldGain > 0 ? ` +${battle.bossIntent.shieldGain}🛡` : ''}
                  {battle.bossIntent.suppressHero ? ' +SUPPRESS' : ''}
                </span>
                {battle.bossIntent.counterable && !battle.bossIntentInterrupted && (
                  <span
                    style={{
                      fontSize: 8.5,
                      fontWeight: 800,
                      padding: '1px 5px',
                      background: '#f59e0b',
                      color: '#020617',
                      borderRadius: 3,
                    }}
                  >
                    INTERRUPTIBLE
                  </span>
                )}
              </div>

              {(battle.bossStatuses.burn > 0 ||
                battle.bossStatuses.corrosion > 0 ||
                battle.bossStatuses.vulnerable > 0 ||
                battle.bossStatuses.weak > 0) && (
                <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', marginTop: 3 }}>
                  {battle.bossStatuses.burn > 0 && (
                    <span style={statusChip('#f97316')}>Burn {battle.bossStatuses.burn}</span>
                  )}
                  {battle.bossStatuses.corrosion > 0 && (
                    <span style={statusChip('#10b981')}>Corrosion {battle.bossStatuses.corrosion}</span>
                  )}
                  {battle.bossStatuses.vulnerable > 0 && (
                    <span style={statusChip('#ef4444')}>Vuln {battle.bossStatuses.vulnerable}t</span>
                  )}
                  {battle.bossStatuses.weak > 0 && (
                    <span style={statusChip('#a855f7')}>Weak {battle.bossStatuses.weak}t</span>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Compact Objective Strip on Turn 1 */}
        {battle.turn === 1 && (
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              padding: '2px 9px',
              borderRadius: 5,
              background: 'rgba(15, 23, 42, 0.78)',
              border: '1px solid #22d3ee44',
              fontSize: 9.5,
              color: '#e2e8f0',
            }}
          >
            <span>
              <strong style={{ color: '#22d3ee' }}>Goal:</strong> {missionMeta.primaryObjective}{' '}
              <span style={{ color: '#34d399' }}>({mission.bonusObjective})</span>
            </span>
          </div>
        )}
      </div>

      {/* Center Battlefield Window */}
      <div style={{ flex: 1, minHeight: 98, pointerEvents: 'none' }} />

      {/* Bottom Formation Bar, Ultimate Triggers, Controls & Ability Cards */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6, pointerEvents: 'none' }}>
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 6,
          }}
        >
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
              gap: 6,
              flex: 1,
              minWidth: 250,
            }}
          >
            {battle.heroes.map((heroState, idx) => {
              const theme = getHeroPresentation(heroState.id);
              const ult = ULTIMATES[heroState.id];
              const hpPct = Math.max(0, Math.min(100, (heroState.hp / heroState.maxHp) * 100));
              const isVip = battle.vipSlotIndex === idx;
              const isTargeted = targetedSlots.includes(idx);
              const posInfo = POS_SHORT[heroState.position];
              const ultReady = heroState.alive && heroState.ultCharge >= 100 && battle.status === 'active' && !submitting;
              const isSwapSelected = swapSlotA === idx;

              return (
                <div
                  key={heroState.id}
                  className="hero-panel inc-interactive"
                  onClick={() => handleSlotSwapClick(idx)}
                  style={{
                    padding: '4px 6px',
                    borderColor: isSwapSelected
                      ? '#22d3ee'
                      : ultReady
                        ? '#facc15'
                        : isTargeted
                          ? '#ef4444'
                          : isVip
                            ? '#facc15'
                            : heroState.alive
                              ? theme.primaryColor
                              : '#475569',
                    boxShadow: ultReady ? '0 0 12px rgba(250, 204, 21, 0.45)' : undefined,
                    opacity: heroState.alive ? 1 : 0.5,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 3,
                    cursor: swapMode ? 'pointer' : 'default',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                    <img
                      src={theme.portraitPath}
                      alt={theme.displayName}
                      style={{
                        width: 26,
                        height: 26,
                        borderRadius: 5,
                        border: `1.5px solid ${theme.primaryColor}`,
                        background: '#020617',
                        flexShrink: 0,
                      }}
                    />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 3, fontSize: 9, fontWeight: 700 }}>
                        <span
                          style={{
                            color: '#f8fafc',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          <span style={{ color: posInfo.color }}>[{posInfo.label}]</span>{' '}
                          {isVip ? '★ ' : ''}
                          {theme.displayName}
                        </span>
                        <span style={{ color: heroState.alive ? '#34d399' : '#ef4444', flexShrink: 0 }}>
                          {isTargeted && heroState.alive ? '🎯 ' : ''}
                          {heroState.alive ? `${heroState.hp}` : 'KO'}
                        </span>
                      </div>
                      <div style={{ height: 4, background: '#020617', borderRadius: 2, overflow: 'hidden', marginTop: 2 }}>
                        <div
                          style={{
                            width: `${hpPct}%`,
                            height: '100%',
                            background: theme.primaryColor,
                            transition: 'width 0.2s ease',
                          }}
                        />
                      </div>
                    </div>
                  </div>

                  {/* Hero Status + Ultimate Meter / Activate Button */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                    {ultReady && !swapMode ? (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onUseUltimate(heroState.id);
                        }}
                        style={{
                          flex: 1,
                          padding: '2px 5px',
                          borderRadius: 4,
                          border: '1px solid #fef08a',
                          background: 'linear-gradient(90deg, #f59e0b, #ef4444)',
                          color: '#ffffff',
                          fontSize: 8.5,
                          fontWeight: 800,
                          cursor: 'pointer',
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                        }}
                        title={ult.summary}
                      >
                        ⚡ ULT: {theme.ultimateName}
                      </button>
                    ) : (
                      <div style={{ flex: 1, display: 'flex', alignItems: 'center', gap: 4 }}>
                        <div style={{ flex: 1, height: 3, background: '#020617', borderRadius: 2, overflow: 'hidden' }}>
                          <div
                            style={{
                              width: `${heroState.ultCharge}%`,
                              height: '100%',
                              background: '#facc15',
                              transition: 'width 0.2s ease',
                            }}
                          />
                        </div>
                        <span style={{ fontSize: 8, fontWeight: 700, color: '#facc15' }}>
                          {heroState.ultCharge}%
                        </span>
                      </div>
                    )}

                    {heroState.rage > 0 && (
                      <span style={{ fontSize: 8, fontWeight: 800, color: '#4ade80' }}>
                        +{heroState.rage}R
                      </span>
                    )}
                    {heroState.suppressedTurns > 0 && (
                      <span style={{ fontSize: 8, fontWeight: 800, color: '#e879f9' }}>
                        +1⚡
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Energy, Shield, Swap & End Turn */}
          <div
            className="hero-panel inc-interactive"
            style={{ padding: '5px 8px', display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <span
                style={{
                  padding: '2px 8px',
                  borderRadius: 99,
                  background: '#0891b2',
                  color: '#ffffff',
                  fontSize: 12,
                  fontWeight: 800,
                }}
              >
                ⚡ {battle.energy}/{battle.maxEnergy}
              </span>
              <span style={{ fontSize: 11, fontWeight: 800, color: '#38bdf8' }}>
                🛡 {battle.squadBlock}
              </span>
              {battle.coordinatedBoost > 0 && (
                <span style={{ fontSize: 10, fontWeight: 800, color: '#4ade80' }}>
                  +{battle.coordinatedBoost} ATK
                </span>
              )}
            </div>

            <button
              type="button"
              className="hero-btn"
              disabled={battle.repositionUsedThisTurn || battle.status !== 'active' || submitting}
              onClick={() => {
                setSwapMode((v) => !v);
                setSwapSlotA(null);
              }}
              title="Swap two heroes' formation positions once per turn (+2 Block)"
              style={{
                padding: '5px 7px',
                fontSize: 9.5,
                background: swapMode ? '#0891b2' : '#1e293b',
                color: swapMode ? '#ffffff' : '#22d3ee',
              }}
            >
              {swapMode ? (swapSlotA !== null ? 'Pick 2nd' : 'Cancel') : '⇄ Swap'}
            </button>
            <button
              type="button"
              className="hero-btn"
              onClick={() => setShowFullLog((v) => !v)}
              style={{ padding: '5px 7px', fontSize: 9.5, background: '#1e293b', color: '#cbd5e1' }}
            >
              {showFullLog ? 'Hide' : 'Log'}
            </button>
            <button
              type="button"
              className="hero-btn"
              onClick={onAbortToBriefing}
              style={{ padding: '5px 7px', fontSize: 9.5, background: '#1e293b', color: '#fca5a5' }}
            >
              Exit
            </button>
            <button
              type="button"
              className="hero-btn"
              disabled={submitting || battle.status !== 'active'}
              onClick={onEndTurn}
              style={{
                padding: '6px 13px',
                fontSize: 11,
                background: 'linear-gradient(135deg, #ef4444 0%, #b91c1c 100%)',
                color: '#ffffff',
              }}
            >
              {submitting ? 'Syncing...' : 'END TURN'}
            </button>
          </div>
        </div>

        {/* Combat Log */}
        {showFullLog ? (
          <div
            className="hero-panel inc-interactive inc-scroll"
            style={{
              maxHeight: 92,
              padding: '6px 9px',
              display: 'flex',
              flexDirection: 'column',
              gap: 2,
              fontSize: 10,
            }}
          >
            {[...battle.log].reverse().map((entry, idx) => (
              <div
                key={idx}
                style={{
                  color:
                    entry.actor === 'boss'
                      ? '#fca5a5'
                      : entry.actor === 'ultimate'
                        ? '#facc15'
                        : entry.actor === 'synergy'
                          ? '#38bdf8'
                          : entry.actor === 'rift'
                            ? '#d8b4fe'
                            : entry.actor === 'system'
                              ? '#fde047'
                              : '#bae6fd',
                }}
              >
                <strong>[T{entry.turn}]</strong> {entry.text}
              </div>
            ))}
          </div>
        ) : (
          latestLog && (
            <div
              className="inc-interactive"
              onClick={() => setShowFullLog(true)}
              style={{
                fontSize: 9.5,
                color: latestLog.actor === 'ultimate' || latestLog.actor === 'synergy' ? '#facc15' : '#cbd5e1',
                padding: '2px 8px',
                background: 'rgba(2, 6, 23, 0.72)',
                borderRadius: 4,
                cursor: 'pointer',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
            >
              <strong>[T{latestLog.turn}]</strong> {latestLog.text}
            </div>
          )
        )}

        {/* Illustrated Hand of Ability Cards with Live Effect Predictions */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: `repeat(${Math.max(1, battle.hand.length)}, minmax(0, 1fr))`,
            gap: 7,
          }}
        >
          {battle.hand.map((instance) => {
            const card = CARDS[instance.cardId];
            if (!card) return null;
            const hero = getHeroPresentation(card.heroId);
            const tier = getCardTierStyle(card);
            const cardTitle = getThemedCardTitle(card);
            const cost = getEffectiveCardCost(battle, card);
            const heroAlive = battle.heroes.some((h) => h.id === card.heroId && h.alive);
            const canPlay = battle.status === 'active' && heroAlive && battle.energy >= cost && !submitting;
            const readySynergy = canPlay ? findReadySynergyForHero(battle, card.heroId) : null;
            const partnerHint = !readySynergy ? findHandSynergyPartner(battle, card.heroId) : null;
            const pred = predictCardOutput(battle, card);
            const isComboReady = Boolean(readySynergy) || pred.willInterrupt;

            return (
              <button
                key={instance.instanceId}
                type="button"
                disabled={!canPlay}
                onClick={() => onPlayCard(instance.instanceId)}
                className={`snap-card inc-interactive ${isComboReady ? 'snap-card-combo' : ''}`}
                style={{
                  borderColor: readySynergy
                    ? readySynergy.color
                    : pred.willInterrupt
                      ? '#f59e0b'
                      : tier.frameColor,
                }}
              >
                <div
                  style={{
                    position: 'relative',
                    height: 'clamp(56px, 9.4vh, 82px)',
                    width: '100%',
                    overflow: 'hidden',
                    background: `radial-gradient(circle at 65% 35%, ${hero.primaryColor}44 0%, #050812 88%)`,
                  }}
                >
                  <img
                    src={getCardArtPath(card.id)}
                    alt=""
                    style={{
                      position: 'absolute',
                      inset: 0,
                      width: '100%',
                      height: '100%',
                      objectFit: 'cover',
                      opacity: 0.42,
                      display: 'block',
                    }}
                  />
                  <img
                    src={hero.fullSpritePath}
                    alt={cardTitle}
                    style={{
                      position: 'relative',
                      width: '100%',
                      height: '122%',
                      objectFit: 'contain',
                      objectPosition: '55% 6%',
                      filter: `drop-shadow(0 0 8px ${hero.primaryColor}aa)`,
                      display: 'block',
                    }}
                  />
                  <div
                    style={{
                      position: 'absolute',
                      inset: 0,
                      background: 'linear-gradient(180deg, transparent 32%, rgba(9, 14, 28, 0.96) 100%)',
                    }}
                  />
                  <img
                    src={hero.portraitPath}
                    alt={hero.displayName}
                    style={{
                      position: 'absolute',
                      top: 4,
                      left: 4,
                      width: 22,
                      height: 22,
                      borderRadius: 99,
                      border: `1.5px solid ${hero.primaryColor}`,
                      background: '#020617',
                    }}
                  />
                  <span
                    style={{
                      position: 'absolute',
                      top: 4,
                      right: 4,
                      minWidth: 22,
                      height: 22,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      borderRadius: 99,
                      background:
                        cost > card.cost ? '#a855f7' : cost < card.cost ? '#10b981' : '#020617e6',
                      border: `2px solid ${
                        cost > card.cost ? '#e879f9' : cost < card.cost ? '#86efac' : '#22d3ee'
                      }`,
                      color: cost < card.cost ? '#020617' : cost > card.cost ? '#ffffff' : '#22d3ee',
                      fontSize: 10.5,
                      fontWeight: 800,
                      padding: '0 4px',
                    }}
                  >
                    {cost}
                  </span>

                  <div
                    style={{
                      position: 'absolute',
                      bottom: 3,
                      left: 5,
                      right: 5,
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 3,
                      flexWrap: 'nowrap',
                      overflow: 'hidden',
                    }}
                  >
                    <span
                      className={readySynergy || pred.willInterrupt ? '' : 'inc-hide-xs'}
                      style={{
                        fontSize: 7.5,
                        fontWeight: 800,
                        padding: '1px 4px',
                        borderRadius: 3,
                        background: readySynergy
                          ? readySynergy.color
                          : pred.willInterrupt
                            ? '#f59e0b'
                            : tier.badgeBg,
                        color: readySynergy || pred.willInterrupt ? '#020617' : '#ffffff',
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        minWidth: 0,
                      }}
                    >
                      {readySynergy
                        ? `⚡ ${getThemedSynergyName(readySynergy.id, readySynergy.name)}`
                        : pred.willInterrupt
                          ? '⚡ INTERRUPT'
                          : tier.label}
                    </span>
                    <div style={{ display: 'flex', gap: 2, flexWrap: 'nowrap', flexShrink: 0 }}>
                      {pred.predictedTotalDamage > 0 && (
                        <span style={statBadge(pred.isBoosted ? '#facc15' : '#ef4444')}>
                          {card.hits && card.hits > 1
                            ? `${pred.predictedPerHitDamage}×${card.hits}`
                            : pred.predictedTotalDamage}
                          <span className="inc-hide-xs"> DMG</span>
                          <span className="inc-show-xs" style={{ display: 'none' }}>⚔</span>
                        </span>
                      )}
                      {pred.predictedBlock > 0 && (
                        <span style={statBadge('#38bdf8')}>
                          {pred.predictedBlock}
                          <span className="inc-hide-xs"> BLK</span>
                          <span className="inc-show-xs" style={{ display: 'none' }}>🛡</span>
                        </span>
                      )}
                      {pred.predictedHeal > 0 && (
                        <span style={statBadge('#10b981')}>
                          +{pred.predictedHeal}
                          <span className="inc-hide-xs"> HP</span>
                          <span className="inc-show-xs" style={{ display: 'none' }}>❤</span>
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div style={{ padding: '4px 6px 5px', width: '100%' }}>
                  <div
                    style={{
                      fontSize: 11,
                      fontWeight: 800,
                      color: '#f8fafc',
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                    }}
                  >
                    {cardTitle}
                  </div>
                  <div style={{ fontSize: 9, color: '#cbd5e1', lineHeight: 1.2, marginTop: 1 }}>
                    {card.summary}
                  </div>
                  {partnerHint && (
                    <div style={{ fontSize: 8, color: '#facc15', fontWeight: 700, marginTop: 2 }}>
                      🔗 {partnerHint}
                    </div>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

const statusChip = (color: string) => ({
  fontSize: 8.5,
  fontWeight: 700 as const,
  padding: '1px 5px',
  borderRadius: 3,
  background: `${color}22`,
  border: `1px solid ${color}`,
  color,
});

const statBadge = (color: string) => ({
  fontSize: 7.5,
  fontWeight: 800 as const,
  padding: '1px 4px',
  borderRadius: 3,
  background: '#020617dd',
  border: `1px solid ${color}`,
  color,
  whiteSpace: 'nowrap' as const,
  flexShrink: 0,
});
