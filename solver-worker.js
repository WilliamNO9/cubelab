import Cube from './vendor/cubejs/lib/cube.js';
import './vendor/cubejs/lib/solve.js';

let initialized = false;

export function solveThree(facelets) {
  if (!initialized) {
    Cube.initSolver();
    initialized = true;
  }

  const cube = Cube.fromString(facelets);
  // Keep simple scrambles short before allowing the full two-phase search.
  let solution = null;
  for (let depth = 1; depth <= 4 && solution === null; depth += 1) {
    solution = cube.solve(depth);
  }
  solution ??= cube.solve(30);
  if (solution === null || !cube.move(solution).isSolved()) {
    throw new Error('A solution could not be found. Check the face orientations and try again.');
  }
  return solution.match(/\S+/g) ?? [];
}

if (typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope) {
  self.onmessage = ({ data: { id, facelets } }) => {
    try {
      self.postMessage({ id, moves: solveThree(facelets) });
    } catch (error) {
      self.postMessage({ id, error: error.message });
    }
  };
}
