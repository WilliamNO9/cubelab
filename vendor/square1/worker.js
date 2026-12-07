import { solveSquare1Sectors } from './engine.js';

self.onmessage = ({ data: { top, bottom, flipped } }) => {
  try {
    self.postMessage({ moves: solveSquare1Sectors(top, bottom, flipped) });
  } catch (error) {
    self.postMessage({ error: error.message });
  }
};
