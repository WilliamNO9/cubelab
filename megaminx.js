import './vendor/megaminx/megaminx-model.js';

const model = globalThis.MegaminxModel;
const tableUrl = new URL('./vendor/megaminx/megaminx-ll.json', import.meta.url);
const workerUrl = new URL('./vendor/megaminx/megaminx.worker.js', import.meta.url);
const stickersPerFace = 11;

export const MEGAMINX_FACES = Object.freeze([...model.FACES]);
export const MEGAMINX_SCHEME = Object.freeze([...model.SCHEME]);
export const MEGAMINX_NEIGHBORS = Object.freeze(Object.fromEntries(model.faces.map(face => {
  return [face.id, Object.freeze(face.neighbors.map(index => model.FACES[index]))];
})));

const colorNames = {
  W: 'White', P: 'Purple', G: 'Green', R: 'Red', B: 'Blue', Y: 'Yellow',
  K: 'Pink', A: 'Light green', O: 'Orange', C: 'Light blue', E: 'Cream', S: 'Gray',
};
export const MEGAMINX_COLORS = Object.freeze(Object.fromEntries(MEGAMINX_SCHEME.map(color => {
  return [color, Object.freeze({ name: colorNames[color], css: model.COLORS[color].hex })];
})));

const face = model.faces[0];
const n = face.normal;
const { dot, norm, sub, mul, cross } = model.vec;
const topNeighborNormal = model.NORMALS[face.neighbors[0]];
const up = norm(sub(topNeighborNormal, mul(n, dot(topNeighborNormal, n))));
const right = cross(up, n);
const vertices = face.vertices.map(v => [dot(v, right), -dot(v, up)]);
const minX = Math.min(...vertices.map(([x]) => x));
const minY = Math.min(...vertices.map(([, y]) => y));
const width = Math.max(...vertices.map(([x]) => x)) - minX;
const height = Math.max(...vertices.map(([, y]) => y)) - minY;
const project = v => [(dot(v, right) - minX) / width, (-dot(v, up) - minY) / height];

export const MEGAMINX_ASPECT = width / height;
export const MEGAMINX_CELLS = Object.freeze(face.stickers.map(index => {
  const sticker = model.stickers[index];
  const polygon = Object.freeze(sticker.poly.map(vertex => Object.freeze(project(vertex))));
  const [x, y] = project(sticker.centroid);
  const clipPath = 'polygon(' + polygon.map(([px, py]) => `${px * 100}% ${py * 100}%`).join(', ') + ')';
  return Object.freeze({ polygon, x, y, clipPath });
}));

function moveList(moves) {
  return typeof moves === 'string' ? moves.trim().split(/\s+/).filter(Boolean) : moves;
}

export function applyMegaminxMoves(facelets, moves) {
  if (facelets.length !== model.stickers.length) throw new Error('A Megaminx has 132 stickers.');
  return model.apply(Array.from(facelets), moveList(moves));
}

export function scrambleMegaminx(moves) {
  if (moves !== undefined) return applyMegaminxMoves(model.solvedState(), moves);
  return model.apply(model.solvedState(), model.pochmannScramble());
}

function normalize(facelets) {
  if (!facelets || facelets.length !== model.stickers.length || Array.from(facelets).some(color => !color)) {
    throw new Error('Complete all 12 Megaminx faces before solving.');
  }
  const stickers = Array.from(facelets);
  const centers = new Map(MEGAMINX_SCHEME.map((color, index) => [stickers[index * stickersPerFace], color]));
  if (centers.size !== MEGAMINX_FACES.length) throw new Error('Each Megaminx center needs a different color.');
  const state = stickers.map(color => centers.get(color));
  const counts = Object.fromEntries(MEGAMINX_SCHEME.map(color => [color, 0]));
  for (const color of state) {
    if (!color) throw new Error('Every sticker color must match one of the Megaminx centers.');
    counts[color]++;
  }
  if (Object.values(counts).some(count => count !== stickersPerFace)) {
    throw new Error('A Megaminx needs exactly 11 stickers of each color. Check the saved faces.');
  }
  return state;
}

const validationMessages = {
  'v.pieceBad': 'A Megaminx piece has an invalid color combination. Check sticker colors and face orientation.',
  'v.pieceDup': 'A Megaminx piece appears twice. Check sticker colors and face orientation.',
  'v.parity': 'Two Megaminx pieces appear to be swapped. Check sticker colors and face orientation.',
  'v.twist': 'The Megaminx has an impossible corner twist. Check the corner stickers.',
  'v.flip': 'The Megaminx has an impossible edge flip. Check the edge stickers.',
};

let worker;
let requestId = 0;
let workerUnavailable = false;
const pending = new Map();

function disableWorker(background) {
  if (worker !== background) return;
  workerUnavailable = true;
  worker = undefined;
  background.terminate();
  for (const { resolve } of pending.values()) resolve(null);
  pending.clear();
}

function solverWorker() {
  if (worker) return worker;
  if (workerUnavailable || typeof Worker !== 'function') return null;
  try {
    worker = new Worker(workerUrl);
  } catch {
    workerUnavailable = true;
    return null;
  }
  const background = worker;
  background.onmessage = ({ data }) => {
    const request = data && pending.get(data.id);
    if (!request) return;
    pending.delete(data.id);
    if (data.ok && Array.isArray(data.moves)) request.resolve(data.moves);
    else request.reject(new Error('The Megaminx solver could not complete this position.'));
  };
  background.onerror = event => {
    event.preventDefault();
    disableWorker(background);
  };
  background.onmessageerror = () => disableWorker(background);
  return background;
}

async function loadTable() {
  if (tableUrl.protocol === 'file:' && globalThis.process?.versions?.node) {
    const { readFile } = await import('node:fs/promises');
    return JSON.parse(await readFile(tableUrl, 'utf8'));
  }
  const response = await fetch(tableUrl);
  if (!response.ok) throw new Error('The Megaminx solver data could not load.');
  return response.json();
}

let localSolver;
async function solveLocally(state) {
  localSolver ??= Promise.all([import('./vendor/megaminx/megaminx-solver.js'), loadTable()]).then(([, table]) => {
    const engine = globalThis.MegaminxSolver;
    engine.LL.load(table);
    return engine;
  }).catch(error => {
    localSolver = undefined;
    throw error;
  });
  const engine = await localSolver;
  return engine.solve(state).moves;
}

export async function solveMegaminx(facelets) {
  const state = normalize(facelets);
  const validation = model.validate(state);
  if (!validation.ok) {
    const key = validation.errors[0];
    throw new Error(validationMessages[key] ?? 'The Megaminx colors or face orientation are invalid.');
  }
  if (model.isSolved(state)) return [];

  const background = solverWorker();
  if (background) {
    const moves = await new Promise((resolve, reject) => {
      const id = requestId++;
      pending.set(id, { resolve, reject });
      try {
        background.postMessage({ cmd: 'solve', id, payload: { state } });
      } catch {
        disableWorker(background);
      }
    });
    if (moves !== null) return moves;
  }
  return solveLocally(state);
}
