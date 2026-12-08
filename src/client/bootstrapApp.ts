import { createElement } from 'react';
import { createRoot } from 'react-dom/client';
import * as Phaser from 'phaser';
import { installCrispPhaserText } from './crispPhaserText';
import { BattleArenaScene } from './scenes/BattleArenaScene';
import { IncursionApp } from './ui/IncursionApp';
import { installDomUiSounds, installPhaserUiSounds } from './uiSounds';

export function mountIncursionGame(canvasParentId: string): void {
  installDomUiSounds();

  const uiRoot = document.getElementById('ui-root');
  if (!uiRoot) {
    throw new Error('#ui-root element not found');
  }

  // Do NOT wrap in StrictMode so Phaser is instantiated once
  const root = createRoot(uiRoot);
  root.render(createElement(IncursionApp));

  const container = document.getElementById(canvasParentId);
  const initWidth = container?.clientWidth || window.innerWidth || 800;
  const initHeight = container?.clientHeight || window.innerHeight || 600;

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

  installPhaserUiSounds(game);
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

  if (container && typeof ResizeObserver !== 'undefined') {
    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const { width, height } = entry.contentRect;
        syncSize(Math.floor(width), Math.floor(height));
      }
    });
    observer.observe(container);
  }
}
