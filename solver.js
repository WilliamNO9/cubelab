import Cube from './vendor/cubejs/lib/cube.js';
import { solvePocket } from './pocket.js';

export const FACE_ORDER = Object.freeze(['U', 'R', 'F', 'D', 'L', 'B']);

// For each physical piece, list its face and corner/middle sticker positions
// in the order used by the cubie model. Faces are viewed straight on.
const CORNERS = ['U9 R1 F3', 'U7 F1 L3', 'U1 L1 B3', 'U3 B1 R3',
  'D3 F9 R7', 'D1 L9 F7', 'D7 B9 L7', 'D9 R9 B7'];
const EDGES = ['U6 R2', 'U8 F2', 'U4 L2', 'U2 B2', 'D6 R8', 'D2 F8',
  'D4 L8', 'D8 B8', 'F6 R4', 'F4 L6', 'B6 L4', 'B4 R6'];

const colorOrders = (pieces) => pieces.map((piece) => piece.replaceAll(/[\d ]/g, ''));
const cornerColors = colorOrders(CORNERS);
const edgeColors = colorOrders(EDGES);

function gridSize(size) {
  if (size === 2 || size === 3) return size * size;
  throw new Error('Choose a 2×2 or 3×3 cube.');
}

function stickerIndices(pieces, size) {
  const faceSize = gridSize(size);
  const smallCorners = { 1: 0, 3: 1, 7: 2, 9: 3 };
  return pieces.map((piece) => piece.split(' ').map(([face, position]) => (
    FACE_ORDER.indexOf(face) * faceSize + (size === 2 ? smallCorners[position] : Number(position) - 1)
  )));
}

export const POCKET_CORNER_INDICES = Object.freeze(stickerIndices(CORNERS, 2).map(Object.freeze));
const cornerIndices = { 2: POCKET_CORNER_INDICES, 3: stickerIndices(CORNERS, 3) };
const edgeIndices = stickerIndices(EDGES, 3);

export function solvedFacelets(size = 3) {
  const faceSize = gridSize(size);
  return FACE_ORDER.map((face) => face.repeat(faceSize)).join('');
}

function assertFaceletCount(facelets, faceSize) {
  if (facelets?.length !== 6 * faceSize) {
    throw new Error(`Enter all ${6 * faceSize} stickers before solving.`);
  }
}

function readPieces(facelets, stickerGroups, pieceColors, name) {
  const permutation = [];
  const orientation = [];
  const seen = new Set();

  for (const indices of stickerGroups) {
    const colors = indices.map((index) => facelets[index]).join('');
    let turn = 0;
    let piece = -1;
    for (; turn < indices.length; turn += 1) {
      piece = pieceColors.indexOf(colors.slice(turn) + colors.slice(0, turn));
      if (piece !== -1) break;
    }
    if (piece === -1 || seen.has(piece)) {
      throw new Error(`The cube has an invalid or repeated ${name} color combination. Check sticker colors and face orientation.`);
    }
    seen.add(piece);
    permutation.push(piece);
    orientation.push(turn);
  }

  return { permutation, orientation };
}

function parity(permutation) {
  let inversions = 0;
  for (let right = 1; right < permutation.length; right += 1) {
    for (let left = 0; left < right; left += 1) {
      if (permutation[left] > permutation[right]) inversions += 1;
    }
  }
  return inversions % 2;
}

function validate(facelets, size) {
  const faceSize = gridSize(size);
  assertFaceletCount(facelets, faceSize);

  const counts = new Map(FACE_ORDER.map((face) => [face, 0]));
  for (const face of facelets) {
    if (!counts.has(face)) throw new Error('Fill in every sticker before solving.');
    counts.set(face, counts.get(face) + 1);
  }
  if ([...counts.values()].some((count) => count !== faceSize)) {
    throw new Error(`The cube needs exactly ${faceSize} stickers of each color. Check the scanned faces and edit any incorrect colors.`);
  }
  if (size === 3 && FACE_ORDER.some((face, index) => facelets[index * faceSize + 4] !== face)) {
    throw new Error('A center color is on the wrong face. Check the scan order and face orientation.');
  }

  const corners = readPieces(facelets, cornerIndices[size], cornerColors, 'corner');
  if (corners.orientation.reduce((sum, turn) => sum + turn, 0) % 3 !== 0) {
    throw new Error('The corner twists are impossible for a working cube. Check the corner sticker colors.');
  }
  if (size === 3) {
    const edges = readPieces(facelets, edgeIndices, edgeColors, 'edge');
    if (edges.orientation.reduce((sum, turn) => sum + turn, 0) % 2 !== 0) {
      throw new Error('The edge flips are impossible for a working cube. Check the edge sticker colors.');
    }
    if (parity(corners.permutation) !== parity(edges.permutation)) {
      throw new Error('Two pieces appear to be swapped. Check the sticker colors and face orientation.');
    }
  }
  return corners;
}

function movePermutation(size, face) {
  const cube = new Cube().move(face);
  const permutation = Array.from({ length: 6 * gridSize(size) }, (_, index) => index);

  function movePieces(groups, positions, orientations) {
    groups.forEach((target, groupIndex) => {
      const source = groups[positions[groupIndex]];
      const turn = orientations[groupIndex];
      source.forEach((index, offset) => {
        permutation[target[(offset + turn) % target.length]] = index;
      });
    });
  }

  movePieces(cornerIndices[size], cube.cp, cube.co);
  if (size === 3) movePieces(edgeIndices, cube.ep, cube.eo);
  return permutation;
}

const permutations = new Map();

export function applyMoves(facelets, size, moves) {
  assertFaceletCount(facelets, gridSize(size));
  const tokens = typeof moves === 'string' ? moves.match(/\S+/g) ?? [] : moves;
  let stickers = Array.from(facelets);

  for (const move of tokens) {
    if (!/^[URFDLB][2']?$/.test(move)) throw new Error(`Invalid cube move ${move}.`);
    const [face, suffix] = move;
    const key = `${size}${face}`;
    if (!permutations.has(key)) permutations.set(key, movePermutation(size, face));
    const permutation = permutations.get(key);
    const turns = suffix === '2' ? 2 : suffix === "'" ? 3 : 1;
    for (let turn = 0; turn < turns; turn += 1) stickers = permutation.map((index) => stickers[index]);
  }
  return typeof facelets === 'string' ? stickers.join('') : stickers;
}

export function scrambleFacelets(size = 3, moves = size === 2 ? 12 : 22) {
  const solved = solvedFacelets(size);
  if (typeof moves !== 'number') return applyMoves(solved, size, moves);

  const tokens = [];
  const suffixes = ['', '2', "'"];
  let previousFace;
  for (let index = 0; index < moves; index += 1) {
    const faces = FACE_ORDER.filter((face) => face !== previousFace);
    previousFace = faces[Math.floor(Math.random() * faces.length)];
    tokens.push(previousFace + suffixes[Math.floor(Math.random() * suffixes.length)]);
  }
  return applyMoves(solved, size, tokens);
}

let worker;
let workerUnavailable = false;
let requestId = 0;
const pending = new Map();

function disableWorker(background) {
  if (worker !== background) return;
  worker = undefined;
  workerUnavailable = true;
  background.terminate();
  for (const request of pending.values()) request.resolve(null);
  pending.clear();
}

function workerSolver() {
  if (worker) return worker;
  if (workerUnavailable || typeof Worker !== 'function') return null;
  let background;
  try {
    background = new Worker(new URL('./solver-worker.js', import.meta.url), { type: 'module' });
  } catch {
    workerUnavailable = true;
    return null;
  }
  worker = background;
  background.onmessage = ({ data: { id, moves, error } }) => {
    const request = pending.get(id);
    if (!request) return;
    pending.delete(id);
    if (error) request.reject(new Error(error));
    else request.resolve(moves);
  };
  background.onerror = (event) => {
    event.preventDefault();
    disableWorker(background);
  };
  background.onmessageerror = () => disableWorker(background);
  return background;
}

export async function solveCube(facelets, size = 3) {
  const corners = validate(facelets, size);
  const state = typeof facelets === 'string' ? facelets : facelets.join('');
  if (state === solvedFacelets(size)) return [];
  if (size === 2) return solvePocket(corners.permutation, corners.orientation);

  const background = workerSolver();
  if (background) {
    const moves = await new Promise((resolve, reject) => {
      const id = requestId++;
      pending.set(id, { resolve, reject });
      try {
        background.postMessage({ id, facelets: state });
      } catch {
        disableWorker(background);
      }
    });
    if (moves !== null) return moves;
  }
  const { solveThree } = await import('./solver-worker.js');
  return solveThree(state);
}
