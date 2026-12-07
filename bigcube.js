import NxNModel from './vendor/bigcube/nxn-model.js';

const MIN_SIZE = 4;
const MAX_SIZE = 15;
const faces = [...NxNModel.FACES];
const normalizedScheme = Object.fromEntries(faces.map(face => [face, face]));

function assertSize(size) {
  if (!Number.isInteger(size) || size < MIN_SIZE || size > MAX_SIZE) {
    throw new Error('Choose a cube size from 4×4 through 15×15.');
  }
}

function stickerArray(facelets, size) {
  assertSize(size);
  const count = 6 * size ** 2;
  if (facelets?.length !== count) {
    throw new Error(`Enter all ${count} stickers before solving.`);
  }
  return Array.from(facelets);
}

export function solvedBigCube(size) {
  assertSize(size);
  return NxNModel.solvedState(size, normalizedScheme);
}

export function applyBigCubeMoves(facelets, size, moves) {
  let stickers = stickerArray(facelets, size);
  const tokens = typeof moves === 'string' ? moves.match(/\S+/g) ?? [] : moves;
  const model = NxNModel.build(size);
  for (const move of tokens) {
    const token = NxNModel.normalize(size, move);
    if (!token || !model.moves[token]) throw new Error(`Invalid cube move ${move}.`);
    stickers = NxNModel.applyPerm(stickers, model.moves[token].perm);
  }
  return stickers;
}

export function scrambleBigCube(size, moves) {
  const solved = solvedBigCube(size);
  return applyBigCubeMoves(solved, size, moves ?? NxNModel.randomScramble(size));
}

export function describeBigCubeMove(move, size = MIN_SIZE) {
  assertSize(size);
  const token = NxNModel.normalize(size, move);
  const turn = NxNModel.build(size).moves[token];
  if (!turn) throw new Error(`Invalid cube move ${move}.`);
  const direction = token.endsWith('2') ? '180°'
    : token.endsWith("'") ? '90° counterclockwise' : '90° clockwise';
  return { face: turn.face, depths: turn.depths, kind: turn.kind, direction };
}

function validationMessage(issue) {
  const { k, p } = issue ?? {};
  if (k === 'v.unpainted') return 'Enter every sticker before solving.';
  if (k === 'v.countMoreN' || k === 'v.countLessN' || k === 'v.missing') {
    return `There must be exactly ${p?.per ?? 'one face of'} stickers of each color. Check the saved faces.`;
  }
  if (k === 'v.dupCenter') return 'Each fixed center needs a different color. Check the center stickers.';
  if (k === 'v.cornerBad' || k === 'v.cornerDup' || k === 'v.twist') {
    return 'The corner colors or twists are impossible. Check the corner stickers and face orientation.';
  }
  if (k === 'v.edgeBad' || k === 'v.edgeDup' || k === 'v.wingBad' || k === 'v.wingDup' || k === 'v.wingFlip' || k === 'v.flip') {
    return 'The edge pieces do not match a physical cube. Check the edge stickers and face orientation.';
  }
  if (k === 'v.parity' || k === 'v.centerOrbit') {
    return 'These stickers are in an impossible arrangement. Check the center and edge pieces.';
  }
  return 'Check the sticker colors and the orientation of each saved face.';
}

function runWorker(facelets, size, method) {
  const reduction = method === 'reduction';
  const fast = method === 'fast';
  const timeoutMs = fast ? 30_000 : 90_000;
  return new Promise((resolve, reject) => {
    let worker;
    try {
      const url = reduction
        ? new URL('./vendor/bigcube/cube4-worker.js', import.meta.url)
        : new URL('./vendor/bigcube/gullicube-worker.js', import.meta.url);
      worker = new Worker(url, reduction ? { type: 'module' } : undefined);
    } catch {
      reject(new Error('The large cube solver could not start. Open CubeLab in its own browser tab and try again.'));
      return;
    }

    const timeout = setTimeout(() => finish(reject, new Error('The solve timed out. Check the saved stickers and try again.')), timeoutMs);
    function finish(callback, value) {
      clearTimeout(timeout);
      worker.terminate();
      callback(value);
    }

    worker.onmessage = ({ data }) => {
      if (data?.id !== 1 || data.progress) return;
      if (data.ok && Array.isArray(data.moves)) finish(resolve, data.moves);
      else finish(reject, new Error('Could not solve this cube. Check the saved stickers and face orientation.'));
    };
    worker.onerror = event => {
      event.preventDefault();
      finish(reject, new Error('The large cube solver could not start. Open CubeLab in its own browser tab and try again.'));
    };
    worker.onmessageerror = () => finish(reject, new Error('The large cube solver returned an unreadable result. Try again.'));
    worker.postMessage({ id: 1, cmd: 'solve', payload: { n: size, facelets, fast } });
  });
}

function wingSetup(size) {
  return Array.from({ length: Math.floor(size / 2) - 1 }, (_, i) => {
    const depth = i + 2;
    return [`${depth}R`, `${depth}U'`];
  }).flat();
}

export async function solveBigCube(facelets, size) {
  const stickers = stickerArray(facelets, size);
  const validation = NxNModel.validate(size, stickers, { prefer: 'centers' });
  if (!validation.ok) throw new Error(validationMessage(validation.issues[0]));
  if (NxNModel.isSolved(size, stickers)) return [];
  if (size > 4 && !globalThis.crossOriginIsolated) {
    throw new Error('Solving a 5×5 or larger cube requires opening CubeLab in its own browser tab.');
  }

  const attempts = globalThis.crossOriginIsolated
    ? [{ method: 'fast', setup: [] }, { method: 'fast', setup: wingSetup(size) },
      { method: size === 4 ? 'reduction' : 'quality', setup: [] }]
    : [{ method: 'reduction', setup: [] }];
  let lastError;
  for (const { method, setup } of attempts) {
    try {
      const adjusted = setup.length
        ? applyBigCubeMoves(validation.facelets, size, setup).join('') : validation.facelets;
      const moves = setup.concat(await runWorker(adjusted, size, method));
      if (!NxNModel.isSolved(size, applyBigCubeMoves(stickers, size, moves))) {
        throw new Error('The solver could not verify the solution. Check the saved stickers and try again.');
      }
      return moves;
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError;
}
