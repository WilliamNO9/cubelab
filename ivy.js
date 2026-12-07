export const IVY_FACES = Object.freeze(['U', 'R', 'F', 'D', 'L', 'B']);

// On each face, read the upper corner, the large middle sticker, then
// the lower corner. Start with an upper-left to lower-right front face.
export const IVY_DIAGONALS = Object.freeze({
  U: 'tr-bl', R: 'tr-bl', F: 'tl-br',
  D: 'tr-bl', L: 'tr-bl', B: 'tl-br',
});

export const IVY_CORNERS = Object.freeze({
  UFL: 'top-front-left',
  UBR: 'top-back-right',
  DFR: 'bottom-front-right',
  DLB: 'bottom-back-left',
});

const faceSize = 3;
const cornerSlots = {
  UFL: [['U', 2], ['F', 0], ['L', 0]],
  UBR: [['U', 0], ['B', 0], ['R', 0]],
  DFR: [['D', 0], ['F', 2], ['R', 2]],
  DLB: [['D', 2], ['B', 2], ['L', 2]],
};
const faceletIndex = (face, slot) => IVY_FACES.indexOf(face) * faceSize + slot;
const cornerIndexes = Object.entries(cornerSlots).map(([move, slots]) => ({
  move,
  faces: slots.map(([face]) => face),
  indexes: slots.map(([face, slot]) => faceletIndex(face, slot)),
}));
const stickerCount = IVY_FACES.length * faceSize;

export function solvedIvy() {
  return IVY_FACES.flatMap(face => Array(faceSize).fill(face));
}

function makePermutations() {
  const moves = new Map();
  for (const { move, indexes, faces } of cornerIndexes) {
    const centers = faces.map(face => faceletIndex(face, 1));
    for (const amount of [1, 2]) {
      const permutation = Array.from({ length: stickerCount }, (_, index) => index);
      for (const piece of [indexes, centers]) {
        piece.forEach((source, index) => {
          // Viewed from the turning corner, these face normals are ordered clockwise.
          permutation[piece[(index + amount) % piece.length]] = source;
        });
      }
      moves.set(amount === 1 ? move : move + "'", permutation);
    }
  }
  return moves;
}

const permutations = makePermutations();

export function applyIvyMoves(facelets, moves) {
  if (facelets?.length !== stickerCount) {
    throw new Error('An Ivy Cube needs three stickers on each of its six faces.');
  }
  let state = Array.from(facelets);
  const sequence = typeof moves === 'string' ? moves.trim().split(/\s+/).filter(Boolean) : moves;
  for (const token of sequence) {
    const move = token.replace('’', "'");
    const permutation = permutations.get(move);
    if (!permutation) throw new Error(`Unknown Ivy Cube move ${token}.`);
    state = permutation.map(source => state[source]);
  }
  return state;
}

const exampleMoves = "UBR DFR' UFL DLB UBR' DFR DLB' UFL'";
export function scrambleIvy(moves = exampleMoves) {
  return applyIvyMoves(solvedIvy(), moves);
}

function normalize(facelets) {
  if (facelets?.length !== stickerCount) {
    throw new Error('Complete all six Ivy Cube faces before solving.');
  }
  const counts = new Map();
  for (const color of facelets) counts.set(color, (counts.get(color) ?? 0) + 1);
  if (counts.has('') || counts.has(null) || counts.has(undefined) ||
      counts.size !== IVY_FACES.length || [...counts.values()].some(count => count !== faceSize)) {
    throw new Error('An Ivy Cube needs six colors with exactly three stickers of each color.');
  }

  // The four corner pieces turn in place. Each color appears on the two
  // corner pieces of its solved face, so their positions identify the face.
  const cornerColors = cornerIndexes.map(({ indexes }) => new Set(indexes.map(index => facelets[index])));
  if (cornerColors.some(group => group.size !== 3)) {
    throw new Error('Each Ivy Cube corner needs three different colors. Check the corner stickers.');
  }
  const labels = new Map();
  for (const color of counts.keys()) {
    const matching = cornerIndexes.filter((_, index) => cornerColors[index].has(color));
    if (matching.length !== 2) {
      throw new Error('Each color needs two Ivy Cube corner stickers and one center sticker.');
    }
    const face = matching[0].faces.find(candidate => matching[1].faces.includes(candidate));
    labels.set(color, face);
  }
  if (new Set(labels.values()).size !== IVY_FACES.length) {
    throw new Error('The Ivy Cube corner colors do not match. Check the face orientation.');
  }
  return Array.from(facelets, color => labels.get(color)).join('');
}

const solved = solvedIvy().join('');
let pathToSolved;

function invert(move) {
  return move.endsWith("'") ? move.slice(0, -1) : move + "'";
}

function turn(state, permutation) {
  let result = '';
  for (const index of permutation) result += state[index];
  return result;
}

function buildPaths() {
  const paths = new Map([[solved, null]]);
  const queue = [solved];
  for (let head = 0; head < queue.length; head++) {
    const state = queue[head];
    for (const [move, permutation] of permutations) {
      const next = turn(state, permutation);
      if (paths.has(next)) continue;
      paths.set(next, invert(move));
      queue.push(next);
    }
  }
  return paths;
}

export async function solveIvy(facelets) {
  let state = normalize(facelets);
  if (state === solved) return [];
  pathToSolved ??= buildPaths();
  if (!pathToSolved.has(state)) {
    throw new Error('These Ivy Cube stickers form an unreachable arrangement. Check corner order and center colors.');
  }

  const moves = [];
  while (state !== solved) {
    const move = pathToSolved.get(state);
    moves.push(move);
    state = turn(state, permutations.get(move));
  }
  return moves;
}
