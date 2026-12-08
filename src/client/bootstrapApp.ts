import { createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { isSoundMuted, onSoundMutedChanged } from './soundSettings';
import { BattleStageHD2D } from './three/BattleStageHD2D';
import { IncursionApp } from './ui/IncursionApp';
import { installDomUiSounds } from './uiSounds';

async function bootPhaserFallback(container: HTMLElement, canvasParentId: string): Promise<void> {
  const Phaser = await import('phaser');
  const { installCrispPhaserText } = await import('./crispPhaserText');
  const { BattleArenaScene } = await import('./scenes/BattleArenaScene');

  const initWidth = container.clientWidth || window.innerWidth || 800;
  const initHeight = container.clientHeight || window.innerHeight || 600;

  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent: canvasParentId,
    width: initWidth,
    height: initHeight,
    backgroundColor: '#050812',
    render: {
      antialias: true,
      roundPixels: true,
    },
    scale: {
      mode: Phaser.Scale.RESIZE,
      autoCenter: Phaser.Scale.NO_CENTER,
    },
    fps: {
      target: 60,
      forceSetTimeOut: true,
    },
    scene: [BattleArenaScene],
  });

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
  installCrispPhaserText(game);

  const syncSize = (width: number, height: number): void => {
    if (width <= 0 || height <= 0) return;
    game.scale.setGameSize(width, height);
    game.scale.resize(width, height);
    const canvas = game.canvas;
    if (canvas) {
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      canvas.style.marginLeft = '0px';
      canvas.style.marginTop = '0px';
    }
  };

  if (typeof ResizeObserver !== 'undefined') {
    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const { width, height } = entry.contentRect;
        syncSize(Math.floor(width), Math.floor(height));
      }
    });
    observer.observe(container);
  }
}

export function mountIncursionGame(canvasParentId: string): void {
  installDomUiSounds();

  const uiRoot = document.getElementById('ui-root');
  if (!uiRoot) {
    throw new Error('#ui-root element not found');
  }

  const root = createRoot(uiRoot);
  root.render(createElement(IncursionApp));

  const container = document.getElementById(canvasParentId);
  if (!container) return;

  const rendererParam =
    typeof window !== 'undefined'
      ? new URLSearchParams(window.location.search).get('renderer')
      : null;

  if (rendererParam === 'phaser') {
    void bootPhaserFallback(container, canvasParentId);
    return;
  }

  if (rendererParam === 'mannequin') {
    void import('./three/BattleStage3D')
      .then(({ BattleStage3D }) => BattleStage3D.mount(container))
      .catch(() => bootPhaserFallback(container, canvasParentId));
    return;
  }

  // Default: HD-2D / 2.5D Illustrated Three.js renderer (with automatic Phaser fallback if WebGL fails)
  void BattleStageHD2D.mount(container).catch((err) => {
    console.warn('[HD-2D] WebGL Three.js unavailable, falling back to Phaser:', err);
    void bootPhaserFallback(container, canvasParentId);
  });
}
