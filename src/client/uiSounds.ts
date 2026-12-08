import * as Phaser from 'phaser';
import { isSoundMuted, onSoundMutedChanged } from './soundSettings';

let audioContext: AudioContext | null = null;

const getAudioContext = (): AudioContext => {
  if (!audioContext || audioContext.state === 'closed') {
    audioContext = new AudioContext();
  }
  return audioContext;
};

const playTone = (
  frequency: number,
  duration: number,
  volume: number,
  type: OscillatorType,
  unlockOnGesture = false,
  endFrequency?: number
): void => {
  try {
    if (document.hidden || isSoundMuted()) return;
    const context = getAudioContext();
    if (context.state === 'suspended') {
      if (!unlockOnGesture) return;
      void context
        .resume()
        .then(() => {
          if (!isSoundMuted()) playTone(frequency, duration, volume, type, false, endFrequency);
        })
        .catch(() => undefined);
      return;
    }

    const start = context.currentTime;
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, start);
    if (endFrequency !== undefined) {
      oscillator.frequency.exponentialRampToValueAtTime(Math.max(40, endFrequency), start + duration);
    }
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(volume, start + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    oscillator.connect(gain);
    gain.connect(context.destination);
    oscillator.start(start);
    oscillator.stop(start + duration);
  } catch {
    // WebAudio optional when browser gesture/audio is unavailable
  }
};

export const playCombatSfx = (
  kind:
    | 'attack'
    | 'block'
    | 'heal'
    | 'counter'
    | 'synergy'
    | 'ultimate'
    | 'reposition'
    | 'boss_hit'
    | 'rift'
    | 'victory'
    | 'defeat'
): void => {
  switch (kind) {
    case 'attack':
      playTone(440, 0.11, 0.08, 'sawtooth', true, 160);
      break;
    case 'block':
      playTone(320, 0.12, 0.07, 'triangle', true, 540);
      break;
    case 'heal':
      playTone(520, 0.16, 0.06, 'sine', true, 780);
      break;
    case 'counter':
      playTone(680, 0.14, 0.08, 'square', true, 960);
      break;
    case 'synergy':
      playTone(523, 0.14, 0.08, 'triangle', true, 784);
      setTimeout(() => playTone(784, 0.2, 0.08, 'sine', true, 1175), 75);
      break;
    case 'ultimate':
      playTone(330, 0.16, 0.09, 'sawtooth', true, 660);
      setTimeout(() => playTone(660, 0.18, 0.09, 'square', true, 1320), 80);
      setTimeout(() => playTone(220, 0.28, 0.09, 'triangle', true, 110), 170);
      break;
    case 'reposition':
      playTone(400, 0.09, 0.06, 'sine', true, 600);
      break;
    case 'boss_hit':
      playTone(170, 0.22, 0.09, 'sawtooth', true, 55);
      break;
    case 'rift':
      playTone(260, 0.25, 0.07, 'sine', true, 620);
      break;
    case 'victory':
      playTone(523, 0.14, 0.08, 'triangle', true, 659);
      setTimeout(() => playTone(784, 0.24, 0.08, 'triangle', true, 1046), 110);
      break;
    case 'defeat':
      playTone(240, 0.22, 0.08, 'sawtooth', true, 120);
      setTimeout(() => playTone(140, 0.3, 0.08, 'sawtooth', true, 75), 140);
      break;
  }
};

const DOM_UI_SELECTOR = 'button, a[href], input, select, textarea, [role="button"]';

const closestUiControl = (target: EventTarget | null): Element | null =>
  target instanceof Element ? target.closest(DOM_UI_SELECTOR) : null;

export const installDomUiSounds = (): void => {
  onSoundMutedChanged((muted) => {
    if (muted && audioContext?.state === 'running') void audioContext.suspend();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && audioContext?.state === 'running') void audioContext.suspend();
  });
  document.addEventListener('click', (event) => {
    const control = closestUiControl(event.target);
    if (!control || control.matches(':disabled, [aria-disabled="true"]')) return;
    playTone(520, 0.06, 0.045, 'triangle', true);
  });
};

export const installPhaserUiSounds = (game: Phaser.Game): void => {
  const syncGameMute = (): void => {
    game.sound.mute = document.hidden || isSoundMuted();
  };
  syncGameMute();
  const stopSoundListener = onSoundMutedChanged((muted) => {
    game.sound.mute = document.hidden || muted;
  });
  document.addEventListener('visibilitychange', syncGameMute);
  game.events.once(Phaser.Core.Events.DESTROY, () => {
    stopSoundListener();
    document.removeEventListener('visibilitychange', syncGameMute);
  });
};
