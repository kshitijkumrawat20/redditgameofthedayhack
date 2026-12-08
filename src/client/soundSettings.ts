const SOUND_MUTED_KEY = 'incursion_sound_muted';
const SOUND_CHANGED_EVENT = 'incursionSoundChanged';

export const isSoundMuted = (): boolean => localStorage.getItem(SOUND_MUTED_KEY) === '1';

export const setSoundMuted = (muted: boolean): void => {
  localStorage.setItem(SOUND_MUTED_KEY, muted ? '1' : '0');
  window.dispatchEvent(new CustomEvent(SOUND_CHANGED_EVENT, { detail: { muted } }));
};

export const toggleSoundMuted = (): boolean => {
  const muted = !isSoundMuted();
  setSoundMuted(muted);
  return muted;
};

export const onSoundMutedChanged = (handler: (muted: boolean) => void): (() => void) => {
  const listener = (event: Event): void => {
    if (event instanceof CustomEvent && typeof event.detail?.muted === 'boolean') {
      handler(event.detail.muted);
    }
  };
  window.addEventListener(SOUND_CHANGED_EVENT, listener);
  return () => window.removeEventListener(SOUND_CHANGED_EVENT, listener);
};
