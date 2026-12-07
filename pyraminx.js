export const PYRAMINX_FACES = Object.freeze(['F', 'R', 'L', 'D']);

const vertices = ['U', 'L', 'R', 'B'];
const faceVertices = [
  [0, 1, 2],
  [0, 2, 3],
  [0, 3, 1],
  [3, 2, 1],
];
const oppositeFace = [3, 1, 2, 0];

// Barycentric coordinates of the nine sticker centers, in rows of 1, 3, and 5.
const stickerWeights = [
  [7, 1, 1],
  [4, 4, 1], [5, 2, 2], [4, 1, 4],
  [1, 7, 1], [2, 5, 2], [1, 4, 4], [2, 2, 5], [1, 1, 7],
];
const stickers = faceVertices.flatMap(face => stickerWeights.map(weights => {
  const coordinates = [0, 0, 0, 0];
  face.forEach((vertex, index) => {
    coordinates[vertex] = weights[index];
  });
  return coordinates;
}));
const stickerIndexes = new Map(stickers.map((coordinates, index) => [coordinates.join(','), index]));
const mainStickerIndexes = stickers.flatMap((coordinates, index) => coordinates.includes(7) ? [] : [index]);
const compactIndexes = new Map(mainStickerIndexes.map((index, compactIndex) => [index, compactIndex]));
const centerIndexes = vertices.map((_, vertex) =>
  stickers.flatMap((coordinates, index) => coordinates[vertex] === 5 ? [index] : []));
const tipIndexes = vertices.map((_, vertex) =>
  stickers.flatMap((coordinates, index) => coordinates[vertex] === 7 ? [index] : []));
const edgeIndexesByVertices = new Map();
stickers.forEach((coordinates, index) => {
  const endpoints = coordinates.flatMap((weight, vertex) => weight === 4 ? [vertex] : []);
  if (endpoints.length === 2) {
    const key = endpoints.join('');
    if (!edgeIndexesByVertices.has(key)) edgeIndexesByVertices.set(key, []);
    edgeIndexesByVertices.get(key).push(index);
  }
});
const edgeIndexes = [...edgeIndexesByVertices.values()];

function makePermutation(vertex, minimumWeight, direction) {
  const ring = faceVertices[oppositeFace[vertex]];
  const permutation = Array.from(stickers.keys());
  stickers.forEach((coordinates, source) => {
    if (coordinates[vertex] < minimumWeight) return;

    // The opposite face appears clockwise when viewed from the turning vertex.
    const rotated = coordinates.slice();
    ring.forEach((endpoint, index) => {
      rotated[ring[(index + direction) % 3]] = coordinates[endpoint];
    });
    permutation[stickerIndexes.get(rotated.join(','))] = source;
  });
  return permutation;
}

const permutations = new Map();
for (const [vertex, name] of vertices.entries()) {
  permutations.set(name, makePermutation(vertex, 4, 1));
  permutations.set(name + "'", makePermutation(vertex, 4, 2));
  permutations.set(name.toLowerCase(), makePermutation(vertex, 7, 1));
  permutations.set(name.toLowerCase() + "'", makePermutation(vertex, 7, 2));
}
const mainMoves = vertices.flatMap(name => [name, name + "'"]);
const compactPermutations = mainMoves.map(move =>
  mainStickerIndexes.map(destination => compactIndexes.get(permutations.get(move)[destination])));

export function solvedPyraminx() {
  return PYRAMINX_FACES.flatMap(face => Array(stickerWeights.length).fill(face));
}

export function applyPyraminxMoves(facelets, moves) {
  const sequence = typeof moves === 'string' ? moves.trim().split(/\s+/).filter(Boolean) : moves;
  let state = Array.from(facelets);
  if (state.length !== stickers.length) throw new Error('A Pyraminx has 36 stickers.');
  for (const notation of sequence) {
    const move = notation.replace('’', "'");
    const permutation = permutations.get(move);
    if (!permutation) throw new Error(`Unknown Pyraminx move ${notation}.`);
    state = permutation.map(source => state[source]);
  }
  return state;
}

export const PYRAMINX_EXAMPLE_MOVES = "R U' B L U B' R' L' B U u' l r' b";

export function scramblePyraminx(moves = PYRAMINX_EXAMPLE_MOVES) {
  return applyPyraminxMoves(solvedPyraminx(), moves);
}

function normalizeFacelets(facelets) {
  const input = Array.from(facelets);
  if (input.length !== stickers.length) throw new Error('Complete all four Pyraminx faces before solving.');
  const counts = new Map();
  for (const color of input) counts.set(color, (counts.get(color) || 0) + 1);
  if (counts.has('') || counts.has(null) || counts.has(undefined) ||
      counts.size !== 4 || [...counts.values()].some(count => count !== 9)) {
    throw new Error('A Pyraminx needs four colors with exactly nine stickers of each color.');
  }

  // A three-sticker center piece stays at its vertex. Its missing color is
  // the solved color of the opposite face, even if the center is rotated.
  const colorToFace = new Map();
  for (const [vertex, indexes] of centerIndexes.entries()) {
    const present = new Set(indexes.map(index => input[index]));
    if (present.size !== 3) {
      throw new Error('Each Pyraminx center piece has three different colors. Check the face colors and orientation.');
    }
    const missing = [...counts.keys()].find(color => !present.has(color));
    colorToFace.set(missing, PYRAMINX_FACES[oppositeFace[vertex]]);
  }
  if (colorToFace.size !== 4) {
    throw new Error('The Pyraminx centers do not match. Check the orientation of each scanned face.');
  }
  const state = input.map(color => colorToFace.get(color));
  const solved = solvedPyraminx();
  const pieceColors = (stickers, indexes) => indexes.map(index => stickers[index]).sort().join('');
  const expectedEdges = new Set(edgeIndexes.map(indexes => pieceColors(solved, indexes)));
  for (const indexes of edgeIndexes) {
    if (!expectedEdges.delete(pieceColors(state, indexes))) {
      throw new Error('The Pyraminx edge colors do not match. Check the stickers and face orientation.');
    }
  }
  for (const indexes of tipIndexes) {
    if (pieceColors(state, indexes) !== pieceColors(solved, indexes)) {
      throw new Error('The Pyraminx tip colors do not match. Check the stickers and face orientation.');
    }
  }
  return state;
}

function compactState(state) {
  return mainStickerIndexes.map(index => state[index]).join('');
}

function transition(state, moveIndex) {
  let next = '';
  for (const source of compactPermutations[moveIndex]) next += state[source];
  return next;
}

function searchLayer(frontier, visited, onVisit) {
  const nextLayer = [];
  for (const state of frontier) {
    const lastMove = visited.get(state).move;
    for (let move = 0; move < mainMoves.length; move++) {
      // Two consecutive turns of the same order-three slice are never needed.
      if (lastMove >= 0 && (move >> 1) === (lastMove >> 1)) continue;
      const next = transition(state, move);
      if (visited.has(next)) continue;
      visited.set(next, { previous: state, move });
      if (onVisit?.(next)) return { meeting: next };
      nextLayer.push(next);
    }
  }
  return { frontier: nextLayer };
}

function tracePath(state, visited, inverse = false) {
  const moves = [];
  let step = visited.get(state);
  while (step.move >= 0) {
    moves.push(mainMoves[inverse ? step.move ^ 1 : step.move]);
    step = visited.get(step.previous);
  }
  return inverse ? moves : moves.reverse();
}

let goalDistances;

function solveMain(start, goal) {
  if (start === goal) return [];

  // The maximum optimal distance is 11 for the Pyraminx body. The tips are
  // independent, so two shallow searches cover every reachable body state.
  if (!goalDistances) {
    goalDistances = new Map([[goal, { move: -1 }]]);
    let frontier = [goal];
    for (let depth = 0; depth < 5; depth++) {
      frontier = searchLayer(frontier, goalDistances).frontier;
    }
  }
  if (goalDistances.has(start)) return tracePath(start, goalDistances, true);

  const fromStart = new Map([[start, { move: -1 }]]);
  let frontier = [start];
  for (let depth = 0; depth < 6; depth++) {
    const search = searchLayer(frontier, fromStart, next => goalDistances.has(next));
    if (search.meeting) {
      return [...tracePath(search.meeting, fromStart), ...tracePath(search.meeting, goalDistances, true)];
    }
    frontier = search.frontier;
  }
  throw new Error('These Pyraminx pieces are in an unreachable arrangement. Check the stickers and face orientation.');
}

export async function solvePyraminx(facelets) {
  const start = normalizeFacelets(facelets);
  const goal = solvedPyraminx();
  const moves = solveMain(compactState(start), compactState(goal));
  let current = applyPyraminxMoves(start, moves);
  for (const [vertex, indexes] of tipIndexes.entries()) {
    if (indexes.every(index => current[index] === goal[index])) continue;

    const clockwise = vertices[vertex].toLowerCase();
    const turned = applyPyraminxMoves(current, [clockwise]);
    const move = indexes.every(index => turned[index] === goal[index]) ? clockwise : clockwise + "'";
    current = applyPyraminxMoves(current, [move]);
    if (indexes.some(index => current[index] !== goal[index])) {
      throw new Error('A Pyraminx tip has its colors in the wrong order. Check its three stickers.');
    }
    moves.push(move);
  }
  return moves;
}
