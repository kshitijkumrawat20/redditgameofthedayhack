import { mountIncursionGame } from './bootstrapApp';

if (document.readyState === 'complete' || document.readyState === 'interactive') {
  mountIncursionGame('phaser-preview-container');
} else {
  document.addEventListener('DOMContentLoaded', () => {
    mountIncursionGame('phaser-preview-container');
  });
}
