import { useEffect, useState, type MouseEvent } from 'react';
import { getWebViewMode, requestExpandedMode, showToast } from '@devvit/web/client';
import type { DailyStateResponse, SubmitRunResponse } from '../../shared/api';
import { CARDS, HEROES, MISSIONS } from '../../shared/incursion/catalog';
import {
  computeMedalTier,
  computeScoreBreakdown,
  createBattleState,
  endTurn as applyEndTurn,
  generateDailyEncounter,
  getDimensionalStability,
  isBonusObjectiveMet,
  playCard as applyPlayCard,
  repositionHero as applyReposition,
  SLOT_POSITIONS,
  useUltimate as applyUseUltimate,
} from '../../shared/incursion/engine';
import type { BattleState, HeroId, PlayerAction, RunMode } from '../../shared/incursion/types';
import { getUtcDateKey } from '../../shared/seed';
import { emitArenaSync, emitArenaVfx, emitIntelToast, onIntelToast } from '../eventBus';
import { isSoundMuted, toggleSoundMuted } from '../soundSettings';
import { getActiveTheme, getHeroPresentation, getThemedSynergyName } from '../theme/rosterTheme';
import { playCombatSfx } from '../uiSounds';
import { BattleView } from './BattleView';
import { BriefingView } from './BriefingView';
import { LeaderboardModal } from './LeaderboardModal';
import { ResultModal } from './ResultModal';
import { SplashView } from './SplashView';

function createLocalFallbackDaily(): DailyStateResponse {
  const dateKey = getUtcDateKey();
  const encounter = generateDailyEncounter(dateKey);
  return {
    status: 'success',
    postId: 'local-preview',
    username: 'LocalPilot',
    isSignedIn: false,
    dateKey,
    encounter,
    rankedAttemptUsed: false,
    rankedResult: null,
    profile: {
      username: 'LocalPilot',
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
    },
    communityRaid: {
      dateKey,
      totalDamage: 0,
      goalDamage: 1200,
      participants: 0,
      userContribution: 0,
      communityVictory: false,
    },
    leaderboard: [],
    userRank: null,
    totalDailyPlayers: 0,
    joinedSubreddit: false,
  };
}

function cloneBattle(state: BattleState): BattleState {
  return structuredClone(state);
}

export function IncursionApp() {
  const [daily, setDaily] = useState<DailyStateResponse | null>(null);
  const [screen, setScreen] = useState<'splash' | 'briefing'>('splash');
  const [selectedHeroes, setSelectedHeroes] = useState<HeroId[]>(['volt9', 'kestrel', 'vesper']);
  const [mode, setMode] = useState<RunMode>('ranked');
  const [battle, setBattle] = useState<BattleState | null>(null);
  const [actions, setActions] = useState<PlayerAction[]>([]);
  const [result, setResult] = useState<SubmitRunResponse | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [showLeaderboard, setShowLeaderboard] = useState(false);
  const [inspectedHero, setInspectedHero] = useState<HeroId | null>(null);
  const [soundMuted, setSoundMutedState] = useState(isSoundMuted);
  const [sharingBusy, setSharingBusy] = useState(false);
  const [hasSharedToday, setHasSharedToday] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [isInlineMode, setIsInlineMode] = useState<boolean>(() => {
    try {
      return getWebViewMode() === 'inline';
    } catch {
      return false;
    }
  });

  const theme = getActiveTheme();

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const stop = onIntelToast((message) => {
      setToast(message);
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => setToast(null), 2600);
    });
    return () => {
      stop();
      if (timer) clearTimeout(timer);
    };
  }, []);

  useEffect(() => {
    fetch('/api/daily/state')
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error(`HTTP ${res.status}`))))
      .then((payload: DailyStateResponse) => {
        setDaily(payload);
        const rec = MISSIONS[payload.encounter.missionId].recommendedTeam;
        setSelectedHeroes([...rec]);
        if (payload.rankedAttemptUsed || !payload.isSignedIn) {
          setMode('practice');
        }
      })
      .catch(() => {
        const fallback = createLocalFallbackDaily();
        setDaily(fallback);
        setSelectedHeroes([...MISSIONS[fallback.encounter.missionId].recommendedTeam]);
        setMode('practice');
      });
  }, []);

  useEffect(() => {
    if (!daily || battle) return;
    emitArenaSync({
      phase: screen,
      bossId: daily.encounter.bossId,
      bossHp: daily.encounter.bossMaxHp,
      bossMaxHp: daily.encounter.bossMaxHp,
      bossShield: 0,
      bossPhase: 1,
      activeRift: daily.encounter.phaseRifts[0],
      stabilityPercent: 100,
      intentTarget: 'frontliner',
      intentDamage: 0,
      intentCounterable: false,
      tauntHeroId: null,
      squadBlock: 0,
      heroes: selectedHeroes.map((id, idx) => ({
        id,
        position: SLOT_POSITIONS[idx] ?? 'support',
        hp: HEROES[id].maxHp,
        maxHp: HEROES[id].maxHp,
        alive: true,
        ultCharge: 0,
        rage: 0,
        suppressed: false,
      })),
    });
  }, [daily, selectedHeroes, battle, screen]);

  const notify = (msg: string): void => {
    emitIntelToast(msg);
    try {
      showToast(msg);
    } catch {
      // Outside Reddit client
    }
  };

  const syncPhaserFromBattle = (next: BattleState): void => {
    emitArenaSync({
      phase: next.status === 'active' ? 'battle' : 'result',
      bossId: next.bossId,
      bossHp: next.bossHp,
      bossMaxHp: next.bossMaxHp,
      bossShield: next.bossShield,
      bossPhase: next.bossPhase,
      activeRift: next.activeRift,
      stabilityPercent: getDimensionalStability(next),
      intentTarget: next.bossIntent.target,
      intentDamage: next.bossIntent.damage,
      intentCounterable: next.bossIntent.counterable,
      tauntHeroId: next.tauntHeroId,
      squadBlock: next.squadBlock,
      heroes: next.heroes.map((h) => ({
        id: h.id,
        position: h.position,
        hp: h.hp,
        maxHp: h.maxHp,
        alive: h.alive,
        ultCharge: h.ultCharge,
        rage: h.rage,
        suppressed: h.suppressedTurns > 0,
      })),
    });
  };

  const handleToggleHero = (heroId: HeroId): void => {
    setSelectedHeroes((prev) => {
      if (prev.includes(heroId)) {
        return prev.filter((id) => id !== heroId);
      }
      if (prev.length >= 3) {
        return [...prev.slice(1), heroId];
      }
      return [...prev, heroId];
    });
  };

  const handleSwapFormation = (slotA: number, slotB: number): void => {
    setSelectedHeroes((prev) => {
      if (slotA < 0 || slotB < 0 || slotA >= prev.length || slotB >= prev.length) return prev;
      const copy = [...prev];
      const tmp = copy[slotA]!;
      copy[slotA] = copy[slotB]!;
      copy[slotB] = tmp;
      return copy;
    });
  };

  const startBattle = (runMode: RunMode, heroesOverride?: HeroId[]): void => {
    if (!daily) return;
    const squad = heroesOverride ?? selectedHeroes;
    if (squad.length !== 3) return;
    const initial = createBattleState(daily.dateKey, squad, runMode);
    setResult(null);
    setActions([]);
    setBattle(initial);
    syncPhaserFromBattle(initial);
    playCombatSfx('rift');
  };

  const handleQuickPlayRecommended = (): void => {
    if (!daily) return;
    const rec = [...MISSIONS[daily.encounter.missionId].recommendedTeam];
    setSelectedHeroes(rec);
    const runMode: RunMode = !daily.rankedAttemptUsed && daily.isSignedIn ? 'ranked' : 'practice';
    setMode(runMode);
    startBattle(runMode, rec);
  };

  const finalizeRun = async (finalState: BattleState, recordedActions: PlayerAction[]): Promise<void> => {
    if (!daily) return;
    setSubmitting(true);

    if (finalState.status === 'victory') {
      playCombatSfx('victory');
      emitArenaVfx({ kind: 'victory' });
    } else {
      playCombatSfx('defeat');
      emitArenaVfx({ kind: 'defeat' });
    }

    const squadHeroes = finalState.heroes.map((h) => h.id);

    try {
      const response = await fetch('/api/daily/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          dateKey: daily.dateKey,
          mode: finalState.mode,
          heroIds: squadHeroes,
          actions: recordedActions,
        }),
      });

      if (!response.ok) {
        if (response.status === 404) {
          throw new Error('Preview mode: run scored locally (Devvit server offline).');
        }
        const errPayload = (await response.json().catch(() => null)) as { message?: string } | null;
        throw new Error(errPayload?.message ?? `Submit failed (${response.status})`);
      }

      const submitPayload = (await response.json()) as SubmitRunResponse;
      setResult(submitPayload);
      setDaily((prev) =>
        prev
          ? {
              ...prev,
              rankedAttemptUsed: prev.rankedAttemptUsed || submitPayload.recordedAsRanked,
              rankedResult: submitPayload.recordedAsRanked
                ? {
                    dateKey: prev.dateKey,
                    challengeNumber: submitPayload.challengeNumber,
                    score: submitPayload.scoreBreakdown.totalScore,
                    victory: submitPayload.victory,
                    turns: submitPayload.turns,
                    maxTurns: submitPayload.maxTurns,
                    heroes: squadHeroes,
                    hpRemaining: submitPayload.hpRemaining,
                    medal: submitPayload.medal,
                    bonusObjectiveMet: submitPayload.bonusObjectiveMet,
                    turnEmojis: submitPayload.turnEmojis,
                    synergiesUsed: submitPayload.synergiesUsed,
                    scoreBreakdown: submitPayload.scoreBreakdown,
                  }
                : prev.rankedResult,
              profile: submitPayload.profile,
              communityRaid: submitPayload.communityRaid,
              leaderboard: submitPayload.leaderboard,
              userRank: submitPayload.userRank,
              totalDailyPlayers: submitPayload.totalDailyPlayers,
            }
          : prev
      );
      if (submitPayload.recordedAsRanked) {
        setMode('practice');
      }
    } catch (error) {
      const breakdown = computeScoreBreakdown(finalState);
      const hpRemaining = finalState.heroes.reduce((s, h) => s + (h.alive ? h.hp : 0), 0);
      setResult({
        status: 'success',
        mode: finalState.mode,
        recordedAsRanked: false,
        challengeNumber: finalState.challengeNumber,
        victory: finalState.status === 'victory',
        turns: finalState.turn,
        maxTurns: finalState.maxTurns,
        hpRemaining,
        medal: computeMedalTier(finalState, breakdown),
        bonusObjectiveMet: isBonusObjectiveMet(finalState),
        turnEmojis: finalState.turnHistory.map((t) => t.emoji),
        synergiesUsed: [...new Set(finalState.synergyNamesUsed)],
        scoreBreakdown: breakdown,
        profile: daily.profile,
        communityRaid: daily.communityRaid,
        leaderboard: daily.leaderboard,
        userRank: daily.userRank,
        totalDailyPlayers: daily.totalDailyPlayers,
      });
      notify(error instanceof Error ? error.message : 'Run scored locally (preview mode).');
    } finally {
      setSubmitting(false);
    }
  };

  const handlePlayCard = (instanceId: string): void => {
    if (!battle || battle.status !== 'active' || submitting) return;
    const playedCardInst = battle.hand.find((c) => c.instanceId === instanceId);
    const cardDef = playedCardInst ? CARDS[playedCardInst.cardId] : undefined;
    const prevPhase = battle.bossPhase;
    const prevDmg = battle.damageDealtTotal;

    const next = cloneBattle(battle);
    const res = applyPlayCard(next, instanceId);
    if (!res.ok) {
      notify(res.error ?? 'Cannot play card');
      return;
    }

    const nextActions: PlayerAction[] = [...actions, { type: 'play_card', instanceId }];
    setBattle(next);
    setActions(nextActions);
    syncPhaserFromBattle(next);

    if (next.lastTriggeredSynergy) {
      playCombatSfx('synergy');
      emitArenaVfx({
        kind: 'synergy',
        ...(cardDef ? { heroId: cardDef.heroId } : {}),
        label: `⚡ ${getThemedSynergyName(next.lastTriggeredSynergy.id, next.lastTriggeredSynergy.name)}!`,
        color: next.lastTriggeredSynergy.color,
      });
    } else if (cardDef) {
      const heroTheme = getHeroPresentation(cardDef.heroId);
      const dmgDiff = next.damageDealtTotal - prevDmg;
      if (next.bossIntentInterrupted || cardDef.kind === 'counter') {
        playCombatSfx('counter');
        emitArenaVfx({
          kind: 'counter',
          heroId: cardDef.heroId,
          label: dmgDiff > 0 ? `COUNTER -${dmgDiff}` : 'COUNTER!',
          color: heroTheme.primaryColor,
        });
      } else if (dmgDiff > 0) {
        playCombatSfx('attack');
        emitArenaVfx({
          kind: 'attack',
          heroId: cardDef.heroId,
          label: `-${dmgDiff}`,
          color: heroTheme.primaryColor,
        });
      } else if (cardDef.heal || cardDef.healAll) {
        playCombatSfx('heal');
        emitArenaVfx({ kind: 'heal', heroId: cardDef.heroId, label: 'HEAL+', color: '#34d399' });
      } else {
        playCombatSfx('block');
        emitArenaVfx({ kind: 'block', heroId: cardDef.heroId, label: 'SHIELD+', color: '#38bdf8' });
      }
    }

    if (next.bossPhase > prevPhase) {
      playCombatSfx('rift');
      emitArenaVfx({ kind: 'rift_shift', label: `PHASE ${next.bossPhase}: ${next.bossPhase === 2 ? 'MASTER OF SORCERY' : 'GOD EMPEROR'}!` });
    }

    if (next.status !== 'active') {
      void finalizeRun(next, nextActions);
    }
  };

  const handleUseUltimate = (heroId: HeroId): void => {
    if (!battle || battle.status !== 'active' || submitting) return;
    const prevPhase = battle.bossPhase;
    const prevDmg = battle.damageDealtTotal;
    const next = cloneBattle(battle);
    const res = applyUseUltimate(next, heroId);
    if (!res.ok) {
      notify(res.error ?? 'Ultimate not ready');
      return;
    }

    const nextActions: PlayerAction[] = [...actions, { type: 'use_ultimate', heroId }];
    setBattle(next);
    setActions(nextActions);
    syncPhaserFromBattle(next);

    const heroTheme = getHeroPresentation(heroId);
    const dmgDiff = next.damageDealtTotal - prevDmg;
    playCombatSfx('ultimate');
    emitArenaVfx({
      kind: 'ultimate',
      heroId,
      label: dmgDiff > 0 ? `${heroTheme.ultimateName.toUpperCase()}! -${dmgDiff}` : heroTheme.ultimateName.toUpperCase(),
      color: heroTheme.primaryColor,
    });

    if (next.bossPhase > prevPhase) {
      playCombatSfx('rift');
      emitArenaVfx({ kind: 'rift_shift', label: `PHASE ${next.bossPhase}: ${next.bossPhase === 2 ? 'MASTER OF SORCERY' : 'GOD EMPEROR'}!` });
    }

    if (next.status !== 'active') {
      void finalizeRun(next, nextActions);
    }
  };

  const handleReposition = (slotA: number, slotB: number): void => {
    if (!battle || battle.status !== 'active' || submitting) return;
    const next = cloneBattle(battle);
    const res = applyReposition(next, slotA, slotB);
    if (!res.ok) {
      notify(res.error ?? 'Cannot swap formation');
      return;
    }
    const nextActions: PlayerAction[] = [...actions, { type: 'reposition', slotA, slotB }];
    setBattle(next);
    setActions(nextActions);
    syncPhaserFromBattle(next);
    playCombatSfx('reposition');
    emitArenaVfx({ kind: 'reposition', label: 'FORMATION SWAP (+2 BLK)' });
  };

  const handleEndTurn = (): void => {
    if (!battle || battle.status !== 'active' || submitting) return;
    const prevPhase = battle.bossPhase;
    const next = cloneBattle(battle);
    const res = applyEndTurn(next);
    if (!res.ok) {
      notify(res.error ?? 'Cannot end turn');
      return;
    }

    const nextActions: PlayerAction[] = [...actions, { type: 'end_turn' }];
    setBattle(next);
    setActions(nextActions);
    syncPhaserFromBattle(next);

    playCombatSfx('boss_hit');
    emitArenaVfx({ kind: 'boss_attack', label: battle.bossIntent.name });

    if (next.bossPhase > prevPhase) {
      playCombatSfx('rift');
      emitArenaVfx({ kind: 'rift_shift', label: `PHASE ${next.bossPhase} RIFT!` });
    }

    if (next.status !== 'active') {
      void finalizeRun(next, nextActions);
    }
  };

  const handleCopyReport = async (text: string): Promise<void> => {
    try {
      await navigator.clipboard.writeText(text);
      notify('Battle Report copied to clipboard!');
    } catch {
      notify('Clipboard unavailable in this view.');
    }
  };

  const handleShareResult = async (customNote: string): Promise<void> => {
    if (!daily || sharingBusy || hasSharedToday) return;
    setSharingBusy(true);
    try {
      const response = await fetch('/api/daily/share', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ dateKey: daily.dateKey, customNote }),
      });
      if (!response.ok) {
        const err = (await response.json().catch(() => null)) as { message?: string } | null;
        throw new Error(err?.message ?? 'Could not post comment');
      }
      setHasSharedToday(true);
      notify('Battle Report posted to Reddit comments!');
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Unable to share in preview mode.');
    } finally {
      setSharingBusy(false);
    }
  };

  const handleJoinSubreddit = async (): Promise<void> => {
    try {
      const response = await fetch('/api/subscribe', { method: 'POST' });
      if (response.ok) {
        setDaily((prev) => (prev ? { ...prev, joinedSubreddit: true } : prev));
        notify('Joined community for daily challenges!');
      }
    } catch {
      notify('Unable to subscribe right now.');
    }
  };

  const handleExpandView = (event: MouseEvent<HTMLButtonElement>): void => {
    try {
      requestExpandedMode(event.nativeEvent, 'game');
      setIsInlineMode(false);
    } catch {
      // Already expanded
    }
  };

  if (!daily) {
    return (
      <div className="inc-shell" style={{ alignItems: 'center', justifyContent: 'center', pointerEvents: 'auto' }}>
        <div className="hero-panel" style={{ padding: '14px 22px', fontSize: 13, borderColor: '#22d3ee' }}>
          INITIALIZING DAILY INCURSION...
        </div>
      </div>
    );
  }

  return (
    <div className="inc-shell">
      <header
        className="inc-interactive"
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 8,
          padding: '5px 12px',
          background: 'rgba(2, 6, 23, 0.86)',
          borderBottom: '1.5px solid rgba(51, 65, 85, 0.6)',
          backdropFilter: 'blur(6px)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
          <button
            type="button"
            onClick={() => {
              if (!battle) setScreen('splash');
            }}
            style={{ background: 'transparent', border: 'none', padding: 0, cursor: battle ? 'default' : 'pointer' }}
          >
            <span className="comic-title" style={{ fontSize: 'clamp(17px, 3vw, 22px)', color: '#22d3ee', whiteSpace: 'nowrap' }}>
              {theme.title}
            </span>
          </button>
          <span
            className="inc-hide-xs"
            style={{ fontSize: 10, fontWeight: 700, color: '#94a3b8', borderLeft: '1px solid #334155', paddingLeft: 8 }}
          >
            u/{daily.username}
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          {isInlineMode && (
            <button
              type="button"
              className="hero-btn"
              onClick={handleExpandView}
              style={{ padding: '4px 9px', fontSize: 10, background: '#22d3ee', color: '#020617' }}
            >
              ⛶ Expand
            </button>
          )}
          <button
            type="button"
            className="hero-btn"
            onClick={() => setSoundMutedState(toggleSoundMuted())}
            aria-label={soundMuted ? 'Unmute audio' : 'Mute audio'}
            style={{ padding: '4px 8px', fontSize: 11, background: '#1e293b', color: '#f8fafc' }}
          >
            {soundMuted ? '🔇' : '🔊'}
          </button>
        </div>
      </header>

      {battle ? (
        <BattleView
          battle={battle}
          onPlayCard={handlePlayCard}
          onUseUltimate={handleUseUltimate}
          onReposition={handleReposition}
          onEndTurn={handleEndTurn}
          onAbortToBriefing={() => {
            setBattle(null);
            setResult(null);
            setScreen('briefing');
          }}
          submitting={submitting}
        />
      ) : screen === 'splash' ? (
        <SplashView
          daily={daily}
          onQuickPlayRecommended={handleQuickPlayRecommended}
          onEnterAssembly={() => setScreen('briefing')}
          onOpenLeaderboard={() => setShowLeaderboard(true)}
        />
      ) : (
        <BriefingView
          daily={daily}
          selectedHeroes={selectedHeroes}
          mode={mode}
          onSelectMode={(nextMode) => setMode(nextMode)}
          onToggleHero={handleToggleHero}
          onSwapFormation={handleSwapFormation}
          onUseRecommended={() => setSelectedHeroes([...MISSIONS[daily.encounter.missionId].recommendedTeam])}
          onDeploy={() => startBattle(mode)}
          onOpenLeaderboard={() => setShowLeaderboard(true)}
          onShareRanked={() => void handleShareResult('')}
          sharingBusy={sharingBusy}
          hasSharedToday={hasSharedToday}
          inspectedHero={inspectedHero}
          onInspectHero={setInspectedHero}
        />
      )}

      {result && battle && (
        <ResultModal
          result={result}
          dateKey={daily.dateKey}
          missionId={battle.missionId}
          selectedHeroes={battle.heroes.map((h) => h.id)}
          survivingHeroes={battle.heroes.filter((h) => h.alive).map((h) => h.id)}
          joinedSubreddit={daily.joinedSubreddit}
          onJoinSubreddit={() => void handleJoinSubreddit()}
          onCopyReport={(txt) => void handleCopyReport(txt)}
          onShareResult={(note) => void handleShareResult(note)}
          sharingBusy={sharingBusy}
          hasSharedToday={hasSharedToday}
          onOpenLeaderboard={() => setShowLeaderboard(true)}
          onPlayPracticeAgain={() => startBattle('practice')}
          onChangeSquad={() => {
            setBattle(null);
            setResult(null);
            setScreen('briefing');
          }}
        />
      )}

      {showLeaderboard && (
        <LeaderboardModal
          dateKey={daily.dateKey}
          currentUsername={daily.username}
          onClose={() => setShowLeaderboard(false)}
        />
      )}

      {toast && (
        <div
          style={{
            position: 'fixed',
            top: 48,
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 80,
            padding: '7px 14px',
            background: '#0f172a',
            border: '2px solid #22d3ee',
            borderRadius: 8,
            boxShadow: '0 6px 16px rgba(0, 0, 0, 0.7)',
            fontSize: 12,
            fontWeight: 700,
            color: '#f8fafc',
            pointerEvents: 'none',
          }}
        >
          {toast}
        </div>
      )}
    </div>
  );
}
