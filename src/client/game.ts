import { mountIncursionGame } from './bootstrapApp';

if (document.readyState === 'complete' || document.readyState === 'interactive') {
  mountIncursionGame('game-container');
} else {
  document.addEventListener('DOMContentLoaded', () => {
    mountIncursionGame('game-container');
  });
}
