export const SKEWB_FACES = Object.freeze(['U', 'R', 'F', 'D', 'L', 'B']);
export const SKEWB_MOVE_CORNERS = Object.freeze({
  R: 'bottom-back-right',
  U: 'top-back-left',
  L: 'bottom-front-left',
  B: 'bottom-back-left',
});

// Each face is seen from outside with the original top/front held as in a cube scan.
const faceAxes = [
  { normal: [0, 1, 0], right: [1, 0, 0], up: [0, 0, -1] },
  { normal: [1, 0, 0], right: [0, 0, -1], up: [0, 1, 0] },
  { normal: [0, 0, 1], right: [1, 0, 0], up: [0, 1, 0] },
  { normal: [0, -1, 0], right: [1, 0, 0], up: [0, 0, 1] },
  { normal: [-1, 0, 0], right: [0, 0, 1], up: [0, 1, 0] },
  { normal: [0, 0, -1], right: [-1, 0, 0], up: [0, 1, 0] },
];
const facePositions = [[-1, 1], [1, 1], [0, 0], [-1, -1], [1, -1]];
const stickersPerFace = facePositions.length;
const stickers = faceAxes.flatMap(({ normal, right, up }) => facePositions.map(([x, y]) => ({
  normal,
  position: normal.map((component, i) => component + x * right[i] + y * up[i]),
})));
const centerIndexes = SKEWB_FACES.map((_, i) => i * stickersPerFace + 2);
const cornerIndexes = new Map();
const indexBySticker = new Map();
const key = vector => vector.join(',');
const stickerKey = (normal, position) => `${key(normal)}:${key(position)}`;

stickers.forEach(({ normal, position }, index) => {
  indexBySticker.set(stickerKey(normal, position), index);
  if (position.some(component => component === 0)) return;
  const pos = key(position);
  if (!cornerIndexes.has(pos)) cornerIndexes.set(pos, []);
  cornerIndexes.get(pos).push(index);
});

const moveAxes = {
  R: [1, -1, -1],
  U: [-1, 1, -1],
  L: [-1, -1, 1],
  B: [-1, -1, -1],
  F: [1, 1, 1],
};
const fixedAxes = ['R', 'U', 'L', 'F'];
const oppositeFaces = { U: 'D', R: 'L', F: 'B' };

function rotateClockwise([x, y, z], [a, b, c]) {
  // Conjugate the rotation about [1, 1, 1] by a reflection on each negative axis.
  return a * b * c === 1
    ? [a * b * y, b * c * z, c * a * x]
    : [a * c * z, b * a * x, c * b * y];
}

function turnPermutation(axis) {
  const permutation = Array.from(stickers.keys());
  for (const [index, { normal, position }] of stickers.entries()) {
    const layer = position.reduce((sum, component, i) => sum + component * axis[i], 0);
    if (layer < 1) continue;
    const target = indexBySticker.get(stickerKey(
      rotateClockwise(normal, axis), rotateClockwise(position, axis),
    ));
    permutation[target] = index;
  }
  return permutation;
}

const permutations = new Map(Object.entries(moveAxes).flatMap(([letter, axis]) => {
  const clockwise = turnPermutation(axis);
  return [[letter, clockwise], [letter + "'", clockwise.map(index => clockwise[index])]];
}));
const fixedMoves = fixedAxes.flatMap(letter => [letter, letter + "'"]);
const searchPermutations = fixedMoves.map(move => permutations.get(move));
const solved = SKEWB_FACES.map(face => face.repeat(stickersPerFace)).join('');

export function solvedSkewb() {
  return [...solved];
}

export function applySkewbMoves(facelets, moves) {
  let state = Array.from(facelets);
  if (state.length !== stickers.length) throw new Error('A Skewb has 30 stickers.');
  const sequence = typeof moves === 'string' ? moves.match(/\S+/g) ?? [] : moves;
  for (const token of sequence) {
    const move = token.replace('’', "'");
    if (!/^[RULB]'?$/.test(move)) throw new Error(`Unknown Skewb move ${token}.`);
    state = permutations.get(move).map(index => state[index]);
  }
  return typeof facelets === 'string' ? state.join('') : state;
}

export function scrambleSkewb(moves = "U B' R L' U' B R' L U B'") {
  return applySkewbMoves(solvedSkewb(), moves);
}

function stickerSet(facelets, indexes) {
  return indexes.map(index => facelets[index]).sort().join('');
}

function normalize(facelets) {
  const input = Array.from(facelets);
  if (input.length !== stickers.length) throw new Error('Complete all six Skewb faces before solving.');
  const counts = new Map();
  for (const color of input) counts.set(color, (counts.get(color) ?? 0) + 1);
  if (counts.has('') || counts.has(null) || counts.has(undefined) ||
      counts.size !== SKEWB_FACES.length || [...counts.values()].some(count => count !== stickersPerFace)) {
    throw new Error('A Skewb needs six colors with exactly five stickers of each color.');
  }
  if (new Set(centerIndexes.map(index => input[index])).size !== SKEWB_FACES.length) {
    throw new Error('Each Skewb center needs a different color. Check the center stickers.');
  }

  const neighbors = new Map([...counts.keys()].map(color => [color, new Set()]));
  for (const indexes of cornerIndexes.values()) {
    const colors = indexes.map(index => input[index]);
    if (new Set(colors).size !== 3) {
      throw new Error('Each Skewb corner needs three different colors. Check the stickers and face order.');
    }
    for (const color of colors) {
      for (const other of colors) if (other !== color) neighbors.get(color).add(other);
    }
  }
  const opposites = new Map();
  for (const [color, adjacent] of neighbors) {
    const options = [...counts.keys()].filter(other => other !== color && !adjacent.has(other));
    if (options.length !== 1) {
      throw new Error('The Skewb corner colors do not form three opposite pairs. Check the stickers and face order.');
    }
    opposites.set(color, options[0]);
  }

  const referenceFaces = Object.keys(oppositeFaces);
  const referenceIndexes = cornerIndexes.get(key(moveAxes.F));
  const referenceColors = referenceIndexes.map(index => input[index]);
  for (let shift = 0; shift < referenceFaces.length; shift++) {
    const mapping = new Map();
    referenceFaces.forEach((face, i) => {
      const color = referenceColors[(i + shift) % referenceFaces.length];
      mapping.set(color, face);
      mapping.set(opposites.get(color), oppositeFaces[face]);
    });
    const normalized = input.map(color => mapping.get(color));
    const fixedCornersMatch = fixedAxes.every(axis => {
      const indexes = cornerIndexes.get(key(moveAxes[axis]));
      return stickerSet(normalized, indexes) === stickerSet(solved, indexes);
    });
    if (fixedCornersMatch) return normalized.join('');
  }
  throw new Error('The Skewb corners do not match a solvable orientation. Check the stickers and face order.');
}

function moveState(state, moveIndex) {
  let next = '';
  for (const source of searchPermutations[moveIndex]) next += state[source];
  return next;
}

function search(start, maxDepth, matches) {
  const visited = new Map([[start, '']]);
  let frontier = [start];
  for (let depth = 0; depth <= maxDepth; depth++) {
    const nextFrontier = [];
    for (const state of frontier) {
      const path = visited.get(state);
      if (matches?.has(state)) return { path, matchPath: matches.get(state) };
      if (depth === maxDepth) continue;
      for (let move = 0; move < fixedMoves.length; move++) {
        const next = moveState(state, move);
        if (visited.has(next)) continue;
        visited.set(next, path + move);
        nextFrontier.push(next);
      }
    }
    frontier = nextFrontier;
  }
  return matches ? null : visited;
}

let solvedPaths;
const physicalAxisNames = new Map(fixedAxes.map(letter => [key(moveAxes[letter]), letter]));

function toWcaMoves(path) {
  const moves = [];
  let frameTurns = 0;
  for (const symbol of path) {
    const [letter, prime] = fixedMoves[Number(symbol)];
    let axis = moveAxes[letter];
    for (let turn = 0; turn < frameTurns; turn++) axis = rotateClockwise(axis, moveAxes.B);
    const physical = physicalAxisNames.get(key(axis));
    if (physical === 'F') {
      // The opposite layer turn has the same effect plus a whole-puzzle rotation.
      // Keep track of that rotation so later turns still refer to the scan frame.
      frameTurns = (frameTurns + (prime ? 2 : 1)) % 3;
    }
    moves.push((physical === 'F' ? 'B' : physical) + (prime ?? ''));
  }
  return moves;
}

export async function solveSkewb(facelets) {
  const state = normalize(facelets);
  if (state === solved) return [];
  // The Skewb has diameter 11, so depths five and six cover every legal position.
  solvedPaths ??= search(solved, 6);
  const result = search(state, 5, solvedPaths);
  if (!result) {
    throw new Error('These Skewb pieces are in an unreachable arrangement. Check the stickers and face orientation.');
  }
  const tail = [...result.matchPath].reverse().map(move => Number(move) ^ 1).join('');
  return toWcaMoves(result.path + tail);
}
