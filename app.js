import { FACE_ORDER, POCKET_CORNER_INDICES, scrambleFacelets, applyMoves, solveCube } from './solver.js';
import { PYRAMINX_FACES, scramblePyraminx, applyPyraminxMoves, solvePyraminx } from './pyraminx.js';
import { scrambleBigCube, applyBigCubeMoves, solveBigCube, describeBigCubeMove } from './bigcube.js';
import { SKEWB_FACES, SKEWB_MOVE_CORNERS, scrambleSkewb, applySkewbMoves, solveSkewb } from './skewb.js';
import { IVY_FACES, IVY_DIAGONALS, IVY_CORNERS, scrambleIvy, applyIvyMoves, solveIvy } from './ivy.js';
import {
  MEGAMINX_FACES, MEGAMINX_COLORS, MEGAMINX_NEIGHBORS,
  MEGAMINX_CELLS, MEGAMINX_ASPECT, scrambleMegaminx, applyMegaminxMoves, solveMegaminx,
} from './megaminx.js';
import { startCamera, stopCamera, sampleFace, cameraErrorMessage } from './scanner.js';

const colors = {
  W: { name: 'White', css: '#edf1f4' },
  Y: { name: 'Yellow', css: '#f5ce4f' },
  R: { name: 'Red', css: '#f47277' },
  O: { name: 'Orange', css: '#f4a268' },
  G: { name: 'Green', css: '#60d6a5' },
  B: { name: 'Blue', css: '#6ea2f5' },
};
const cubeFaceColors = { U: 'W', R: 'R', F: 'G', D: 'Y', L: 'O', B: 'B' };
const pyramidFaceColors = { F: 'G', R: 'R', L: 'B', D: 'Y' };
const cubeFaces = {
  U: { name: 'Top', guide: 'Tilt the top toward the camera. Keep the original front edge at the bottom.' },
  R: { name: 'Right', guide: 'Turn the right face toward the camera. Keep the original top up and the front edge at left.' },
  F: { name: 'Front', guide: 'Hold the original front toward the camera and keep the original top edge up.' },
  D: { name: 'Bottom', guide: 'Tilt the bottom toward the camera. Keep the original front edge at the top.' },
  L: { name: 'Left', guide: 'Turn the left face toward the camera. Keep the original top up and the front edge at right.' },
  B: { name: 'Back', guide: 'Turn the back toward the camera. Keep the original top edge up.' },
};
const pyramidFaces = {
  F: { name: 'Front', guide: 'Choose a front face with one tip pointing up.' },
  R: { name: 'Right', guide: 'Bring the right face forward. Keep the top tip up and the original right tip at lower left.' },
  L: { name: 'Left', guide: 'Bring the left face forward. Keep the top tip up and the original left tip at lower right.' },
  D: { name: 'Base', guide: 'Bring the base forward. Point the original rear tip up and the original right tip at lower left.' },
};
const ivyFaces = {
  ...cubeFaces,
  U: { name: 'Top', guide: 'Choose a front with corner wedges at top left and bottom right. Tilt the top toward the camera with the front edge at the bottom.' },
};
const megaminxFaces = Object.fromEntries(MEGAMINX_FACES.map((face, index) => {
  const above = MEGAMINX_NEIGHBORS[face][0];
  const name = `Face ${index + 1}`;
  const neighbor = MEGAMINX_FACES.indexOf(above) + 1;
  const upperNeighbors = MEGAMINX_NEIGHBORS[face]
    .map(neighborFace => MEGAMINX_FACES.indexOf(neighborFace) + 1)
    .filter(number => number >= 2 && number <= 6)
    .sort((left, right) => left - right);
  let guide = `Hold ${name.toLowerCase()} toward the camera with the shared edge of face ${neighbor} at the top.`;
  if (index === 0) guide = 'Choose a face, then mark the adjacent face across its top edge as face 2.';
  else if (index === 1) guide = 'Hold face 2 toward the camera with the edge it shares with face 1 at the top.';
  else if (index < 6) guide = `Find face ${index + 1} counterclockwise from face ${index} around face 1. Keep the face 1 edge at the top.`;
  else if (index < 11) guide = `Find the lower face bordering faces ${upperNeighbors.join(' and ')}. Keep its edge with face ${neighbor} at the top.`;
  else guide = 'Hold the face opposite face 1 toward the camera. Keep the edge it shares with face 7 at the top.';
  return [face, {
    name,
    guide,
  }];
}));
const triangleSlots = [[2, 0], [1, 1], [2, 1], [3, 1], [0, 2], [1, 2], [2, 2], [3, 2], [4, 2]];
const skewbCells = [
  { x: 0.17, y: 0.17, polygon: [[0, 0], [0.5, 0], [0, 0.5]] },
  { x: 0.83, y: 0.17, polygon: [[0.5, 0], [1, 0], [1, 0.5]] },
  { x: 0.5, y: 0.5, polygon: [[0.5, 0], [1, 0.5], [0.5, 1], [0, 0.5]] },
  { x: 0.17, y: 0.83, polygon: [[0, 0.5], [0.5, 1], [0, 1]] },
  { x: 0.83, y: 0.83, polygon: [[1, 0.5], [1, 1], [0.5, 1]] },
];
const ivyArc = Array.from({ length: 17 }, (_, index) => {
  const angle = index * Math.PI / 32;
  return [Math.sin(angle), Math.cos(angle)];
});
const ivyOppositeArc = ivyArc.map(([x, y]) => [1 - x, 1 - y]);
const ivyCells = [
  { x: 0.17, y: 0.17, polygon: [[0, 0], ...ivyOppositeArc] },
  { x: 0.5, y: 0.5, polygon: [...ivyOppositeArc, ...ivyArc] },
  { x: 0.83, y: 0.83, polygon: [[1, 1], ...ivyArc] },
];

function cubePuzzle(size, name = `${size}×${size} Cube`) {
  return {
    size, area: size ** 2, name, faces: FACE_ORDER, details: cubeFaces, scheme: cubeFaceColors,
    example: () => size <= 3 ? scrambleFacelets(size) : scrambleBigCube(size),
    solve: size <= 3 ? stickers => solveCube(normalizeCube(stickers, size), size) : stickers => solveBigCube(stickers, size),
    apply: (stickers, move) => size <= 3 ? applyMoves(stickers, size, [move]) : applyBigCubeMoves(stickers, size, [move]),
  };
}

const puzzles = {
  '2x2': cubePuzzle(2, '2×2 Pocket Cube'),
  '3x3': cubePuzzle(3),
  '4x4': cubePuzzle(4),
  '5x5': cubePuzzle(5),
  '6x6': cubePuzzle(6),
  '7x7': cubePuzzle(7),
  pyraminx: {
    area: 9, name: 'Pyraminx', faces: PYRAMINX_FACES, details: pyramidFaces, triangle: true,
    scheme: pyramidFaceColors, example: scramblePyraminx, solve: solvePyraminx,
    apply: (stickers, move) => applyPyraminxMoves(stickers, [move]),
  },
  skewb: {
    area: 5, name: 'Skewb', faces: SKEWB_FACES, details: cubeFaces, scheme: cubeFaceColors,
    cells: skewbCells, corners: SKEWB_MOVE_CORNERS, example: scrambleSkewb, solve: solveSkewb,
    apply: (stickers, move) => applySkewbMoves(stickers, [move]),
  },
  ivy: {
    area: 3, name: 'Ivy Cube', faces: IVY_FACES, details: ivyFaces, scheme: cubeFaceColors,
    cells: ivyCells, diagonals: IVY_DIAGONALS, corners: IVY_CORNERS, example: scrambleIvy, solve: solveIvy,
    apply: (stickers, move) => applyIvyMoves(stickers, [move]),
  },
  megaminx: {
    area: 11, name: 'Megaminx', faces: MEGAMINX_FACES, details: megaminxFaces,
    cells: MEGAMINX_CELLS, aspect: MEGAMINX_ASPECT, colors: MEGAMINX_COLORS,
    scanPalette: Object.fromEntries(Object.entries(MEGAMINX_COLORS).map(([color, info]) => [color, info.camera ?? info.css])),
    example: scrambleMegaminx, solve: solveMegaminx,
    apply: (stickers, move) => applyMegaminxMoves(stickers, [move]),
  },
};

const ui = Object.fromEntries([
  'help-button', 'reset-button', 'camera-mode', 'manual-mode', 'camera-button',
  'capture-button', 'example-button', 'save-face', 'solve-button', 'scan-stage',
  'camera-video', 'scan-grid', 'camera-message', 'camera-button-label', 'camera-state',
  'scan-instruction', 'scanner-progress', 'current-face-name', 'faces-count',
  'current-face-hint', 'save-face-label', 'solve-button-label', 'review-status',
  'face-list', 'active-face', 'palette', 'help-dialog', 'help-content', 'reset-dialog',
  'solution-panel', 'solution-heading', 'solution-subtitle', 'solution-current',
  'solution-description', 'solution-count', 'solution-moves', 'solution-previous',
  'solution-next', 'solution-back', 'solution-face', 'solution-face-label',
].map(id => [id, document.getElementById(id)]));
const puzzleButtons = [...document.querySelectorAll('[data-puzzle]')];
const stackedLayout = window.matchMedia('(max-width: 780px)');

let selectedPuzzle = '3x3';
let mode = 'camera';
let cameraOn = false;
let cameraPending = false;
let cameraRequest = 0;
let cameraMessage = '';
let pendingConfirmation;
const sessions = new Map();

function createSession(puzzle) {
  return {
    drafts: puzzle.faces.map(() => Array(puzzle.area).fill(null)),
    saved: puzzle.faces.map(() => false),
    faceIndex: 0,
    selectedColor: puzzle.triangle ? 'G' : 'W',
    message: '',
    isExample: false,
    solution: null,
    step: 0,
    solving: false,
    revision: 0,
  };
}

function currentPuzzle() {
  return puzzles[selectedPuzzle];
}

function faceName(puzzle, face) {
  const { name } = puzzle.details[face];
  return puzzle.colors ? name : `${name} face`;
}

function currentSession() {
  if (!sessions.has(selectedPuzzle)) {
    sessions.set(selectedPuzzle, createSession(currentPuzzle()));
  }
  return sessions.get(selectedPuzzle);
}

function updateFeedback(element, message) {
  element.textContent = message;
  element.hidden = !message;
}

function scrollOnStack(element) {
  if (stackedLayout.matches) element.scrollIntoView({ block: 'start' });
}

function make(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text) element.textContent = text;
  if (tag === 'button') element.type = 'button';
  return element;
}

function setColor(element, color, palette) {
  if (palette[color]) element.style.setProperty('--sticker', palette[color].css);
  else element.style.removeProperty('--sticker');
}

function configureGrid(element, puzzle) {
  element.style.setProperty('--size', puzzle.size ?? 3);
  element.style.setProperty('--face-aspect', puzzle.aspect ?? 1);
  element.classList.toggle('triangular', Boolean(puzzle.triangle));
  element.classList.toggle('freeform', Boolean(puzzle.cells));
  element.classList.toggle('dense-grid', puzzle.size >= 5);
}

function placeTriangle(element, index) {
  const [col, row] = triangleSlots[index];
  const down = (col + row) % 2 === 1;
  element.classList.add('triangle-cell');
  element.classList.toggle('triangle-down', down);
  element.style.setProperty('--col', col);
  element.style.setProperty('--row', row);
  element.dataset.scanY = down ? '0.34' : '0.66';
}

function placeSticker(node, puzzle, face, index) {
  if (puzzle.triangle) {
    placeTriangle(node, index);
    return;
  }
  if (!puzzle.cells) return;

  const { x, y, polygon } = puzzle.cells[index];
  const mirror = puzzle.diagonals?.[face] === 'tr-bl';
  const offset = value => `${(value * 100).toFixed(2)}%`;
  const points = polygon.map(([px, py]) => {
    const innerX = x + (px - x) * 0.95;
    const innerY = y + (py - y) * 0.95;
    return `${offset(mirror ? 1 - innerX : innerX)} ${offset(innerY)}`;
  });
  const sampleX = mirror ? 1 - x : x;
  node.classList.add('freeform-cell');
  node.style.setProperty('--polygon', `polygon(${points.join(',')})`);
  node.style.setProperty('--sample-x', offset(sampleX));
  node.style.setProperty('--sample-y', offset(y));
  node.dataset.scanX = sampleX;
  node.dataset.scanY = y;
  node.dataset.scanSpan = '0.075';
}

function renderStickers(grid, puzzle, face, stickers, onPaint) {
  configureGrid(grid, puzzle);
  const palette = puzzle.colors ?? colors;
  const cells = stickers.map((color, index) => {
    const cell = make(onPaint ? 'button' : 'span', 'sticker');
    placeSticker(cell, puzzle, face, index);
    setColor(cell, color, palette);
    if (onPaint) {
      cell.dataset.sticker = index;
      cell.setAttribute('aria-label', `Sticker ${index + 1}, ${palette[color]?.name ?? 'empty'}`);
      cell.addEventListener('click', () => onPaint(index));
    } else {
      cell.setAttribute('aria-hidden', 'true');
    }
    return cell;
  });
  grid.replaceChildren(...cells);
}

function renderScanGrid(puzzle, face) {
  const grid = ui['scan-grid'];
  const variant = puzzle.diagonals ? `${selectedPuzzle}-${face}` : selectedPuzzle;
  if (grid.dataset.variant === variant) return;
  grid.dataset.variant = variant;
  configureGrid(grid, puzzle);
  const cells = Array.from({ length: puzzle.area }, (_, index) => {
    const cell = make('span', 'scan-cell');
    cell.dataset.scanCell = '';
    placeSticker(cell, puzzle, face, index);
    return cell;
  });
  grid.replaceChildren(...cells);
}

function preserveFocus(container, attribute, handler) {
  const key = container.contains(document.activeElement)
    ? document.activeElement.getAttribute(attribute)
    : null;
  handler();
  if (key !== null) container.querySelector(`[${attribute}="${key}"]`)?.focus({ preventScroll: true });
}

function renderFaceList(puzzle, session) {
  const list = ui['face-list'];
  preserveFocus(list, 'data-face-index', () => {
    const cards = puzzle.faces.map((face, index) => {
      const name = puzzle.details[face].name;
      const active = session.faceIndex === index;
      const saved = session.saved[index];
      const card = make('button', 'face-card');
      card.dataset.faceIndex = index;
      card.classList.toggle('is-selected', active);
      card.classList.toggle('is-saved', saved);
      if (active) card.setAttribute('aria-current', 'true');
      card.setAttribute('aria-label', `${faceName(puzzle, face)}${saved ? ', saved' : ''}`);
      const mini = make('span', 'mini-face');
      mini.setAttribute('aria-hidden', 'true');
      renderStickers(mini, puzzle, face, session.drafts[index]);
      card.append(mini, make('span', 'face-label', name));
      card.addEventListener('click', () => {
        session.faceIndex = index;
        session.message = '';
        cameraMessage = '';
        render();
      });
      return card;
    });
    list.replaceChildren(...cards);
  });
}

function renderPalette(puzzle, session) {
  const list = ui.palette;
  const palette = puzzle.colors ?? colors;
  const ordered = puzzle.triangle ? ['G', 'R', 'B', 'Y', 'W', 'O'] : Object.keys(palette);
  preserveFocus(list, 'data-color', () => {
    list.replaceChildren(...ordered.map(color => {
      const swatch = make('button', 'color-swatch');
      swatch.dataset.color = color;
      swatch.title = palette[color].name;
      swatch.setAttribute('aria-label', palette[color].name);
      swatch.setAttribute('aria-pressed', String(session.selectedColor === color));
      setColor(swatch, color, palette);
      swatch.addEventListener('click', () => {
        session.selectedColor = color;
        renderPalette(puzzle, session);
      });
      return swatch;
    }));
  });
}

function changeFace(session, stickers) {
  session.drafts[session.faceIndex] = stickers;
  session.saved[session.faceIndex] = false;
  session.isExample = false;
  session.revision++;
  session.solving = false;
  session.solution = null;
}

function paintSticker(index) {
  const session = currentSession();
  const stickers = [...session.drafts[session.faceIndex]];
  if (stickers[index] === session.selectedColor) return;
  stickers[index] = session.selectedColor;
  changeFace(session, stickers);
  session.message = '';
  render();
}

function renderCamera(puzzle, session) {
  const face = puzzle.faces[session.faceIndex];
  const guide = puzzle.details[face].guide;
  ui['camera-mode'].setAttribute('aria-pressed', String(mode === 'camera'));
  ui['manual-mode'].setAttribute('aria-pressed', String(mode === 'manual'));
  ui['scan-stage'].classList.toggle('is-live', cameraOn);
  ui['scan-stage'].classList.toggle('is-starting', cameraPending && mode === 'camera' && !cameraOn);
  ui['scan-stage'].classList.toggle('is-manual', mode === 'manual');
  ui['scanner-progress'].textContent = `Face ${session.faceIndex + 1} of ${puzzle.faces.length}`;
  ui['camera-state'].textContent = cameraOn ? 'Camera live' : cameraPending ? 'Starting camera' : 'Camera off';
  ui['scan-instruction'].textContent = guide;
  ui['camera-button'].hidden = mode === 'manual';
  ui['camera-button-label'].textContent = cameraOn ? 'Stop camera' : cameraPending ? 'Cancel startup' : 'Start camera';
  ui['capture-button'].hidden = !cameraOn;
  updateFeedback(ui['camera-message'], cameraMessage);
  renderScanGrid(puzzle, face);
}

function renderReview(puzzle, session) {
  const face = puzzle.faces[session.faceIndex];
  const { guide } = puzzle.details[face];
  const stickers = session.drafts[session.faceIndex];
  const savedCount = session.saved.filter(Boolean).length;
  ui['faces-count'].textContent = `${savedCount} of ${puzzle.faces.length}`;
  ui['current-face-name'].textContent = faceName(puzzle, face);
  ui['current-face-hint'].textContent = mode === 'manual' ? guide : (
    session.saved[session.faceIndex] ? 'Face saved. Select a color to make a correction.' : 'Select a color and tap a sticker to edit.'
  );
  ui['save-face'].disabled = stickers.includes(null) || session.saved[session.faceIndex];
  ui['save-face-label'].textContent = session.saved[session.faceIndex] ? 'Face saved' : 'Save face';
  ui['solve-button'].disabled = savedCount !== puzzle.faces.length || session.solving;
  ui['solve-button-label'].textContent = session.solving ? 'Finding solution…' : 'Solve puzzle';
  updateFeedback(ui['review-status'], session.message);
  renderFaceList(puzzle, session);
  preserveFocus(ui['active-face'], 'data-sticker', () => {
    renderStickers(ui['active-face'], puzzle, face, stickers, paintSticker);
  });
  renderPalette(puzzle, session);
}

function saveFace() {
  const session = currentSession();
  const { faceIndex, drafts, saved } = session;
  if (drafts[faceIndex].includes(null) || saved[faceIndex]) return;
  saved[faceIndex] = true;
  const remaining = saved.findIndex((isSaved, index) => index > faceIndex && !isSaved);
  const next = remaining === -1 ? saved.indexOf(false) : remaining;
  session.faceIndex = next === -1 ? faceIndex : next;
  session.message = '';
  cameraMessage = '';
  render();
  if (next === -1) {
    ui['solve-button'].focus({ preventScroll: true });
  } else if (cameraOn) {
    ui['capture-button'].focus({ preventScroll: true });
    scrollOnStack(ui['scan-stage']);
  } else {
    ui['active-face'].querySelector('button')?.focus({ preventScroll: true });
  }
}

function stopPreview() {
  cameraRequest++;
  cameraOn = false;
  cameraPending = false;
  stopCamera(ui['camera-video']);
}

function setMode(nextMode) {
  if (mode === nextMode) return;
  if (nextMode === 'manual') stopPreview();
  mode = nextMode;
  cameraMessage = '';
  render();
  if (nextMode === 'manual' && stackedLayout.matches) {
    ui.palette.querySelector('[aria-pressed="true"]')?.focus({ preventScroll: true });
    scrollOnStack(ui['active-face'].closest('.review-panel'));
  }
}

async function toggleCamera() {
  if (cameraOn || cameraPending) {
    stopPreview();
    cameraMessage = '';
    renderCamera(currentPuzzle(), currentSession());
    return;
  }
  const request = ++cameraRequest;
  cameraPending = true;
  cameraMessage = '';
  renderCamera(currentPuzzle(), currentSession());
  try {
    const stream = await startCamera(ui['camera-video']);
    if (request !== cameraRequest) {
      stream.getTracks().forEach(track => track.stop());
    } else {
      cameraOn = true;
      stream.getVideoTracks().forEach(track => track.addEventListener('ended', () => {
        if (request !== cameraRequest) return;
        stopPreview();
        cameraMessage = 'The camera disconnected. Start it again or enter the colors manually.';
        renderCamera(currentPuzzle(), currentSession());
      }));
    }
  } catch (error) {
    if (request === cameraRequest) cameraMessage = cameraErrorMessage(error);
  } finally {
    if (request === cameraRequest) {
      cameraPending = false;
      renderCamera(currentPuzzle(), currentSession());
    }
  }
}

function capture() {
  if (!cameraOn) return;
  const puzzle = currentPuzzle();
  const session = currentSession();
  const palette = puzzle.colors ?? colors;
  try {
    const scanOptions = puzzle.scanPalette ? { palette: puzzle.scanPalette, perceptual: true } : {};
    const { colors: captured, confidence } = sampleFace(ui['camera-video'], ui['scan-grid'], puzzle.size ?? 3, scanOptions);
    if (captured.length !== puzzle.area) throw new Error('The camera did not capture a full face.');
    changeFace(session, captured.map(color => palette[color] ? color : null));
    session.message = confidence.some(value => value < 0.45)
      ? 'Some colors are uncertain. Check the stickers or capture again in even lighting.'
      : '';
    cameraMessage = '';
    render();
    ui['save-face'].focus({ preventScroll: true });
    scrollOnStack(ui['active-face'].closest('.review-panel'));
  } catch (error) {
    cameraMessage = error.message || 'Could not capture this face. Align it with the guide and try again.';
    renderCamera(puzzle, session);
  }
}

function loadExample() {
  const puzzle = currentPuzzle();
  const session = currentSession();
  const labels = [...puzzle.example()];
  const stickers = puzzle.scheme ? labels.map(letter => puzzle.scheme[letter]) : labels;
  const faceArea = puzzle.area;
  stopPreview();
  session.drafts = puzzle.faces.map((_, index) => stickers.slice(index * faceArea, (index + 1) * faceArea));
  session.saved.fill(true);
  session.isExample = true;
  session.faceIndex = 0;
  session.message = 'Example loaded. Select Solve puzzle to see the moves.';
  session.revision++;
  session.solving = false;
  session.solution = null;
  cameraMessage = '';
  render();
  ui['solve-button'].focus({ preventScroll: true });
  scrollOnStack(ui['active-face'].closest('.review-panel'));
}

function normalizeCube(stickers, size) {
  const counts = Object.fromEntries(Object.keys(colors).map(color => [color, 0]));
  for (const color of stickers) counts[color]++;
  const area = size ** 2;
  const invalidColor = Object.keys(counts).find(color => counts[color] !== area);
  if (invalidColor) {
    throw new Error(`${colors[invalidColor].name} has ${counts[invalidColor]} stickers. Each color needs ${area}. Check the saved faces.`);
  }

  if (size === 3) {
    const centers = FACE_ORDER.map((_, index) => stickers[index * area + 4]);
    if (new Set(centers).size !== 6) {
      throw new Error('Each center sticker needs a different color. Check the centers of the saved faces.');
    }
    const letters = Object.fromEntries(centers.map((color, index) => [color, FACE_ORDER[index]]));
    return stickers.map(color => letters[color]).join('');
  }

  const neighbors = Object.fromEntries(Object.keys(counts).map(color => [color, new Set()]));
  for (const slots of POCKET_CORNER_INDICES) {
    const corner = slots.map(index => stickers[index]);
    if (new Set(corner).size !== 3) {
      throw new Error('Every corner must have three different colors. Check each face and its orientation.');
    }
    for (const color of corner) {
      for (const adjacent of corner) {
        if (color !== adjacent) neighbors[color].add(adjacent);
      }
    }
  }
  const opposites = {};
  for (const color of Object.keys(counts)) {
    const opposite = Object.keys(counts).filter(candidate => candidate !== color && !neighbors[color].has(candidate));
    if (opposite.length !== 1) {
      throw new Error('The colors do not form three opposite pairs. Check the saved faces and scan orientation.');
    }
    [opposites[color]] = opposite;
  }
  const [up, right, front] = POCKET_CORNER_INDICES[0].map(index => stickers[index]);
  const letters = {
    [up]: 'U', [right]: 'R', [front]: 'F',
    [opposites[up]]: 'D', [opposites[right]]: 'L', [opposites[front]]: 'B',
  };
  return stickers.map(color => letters[color]).join('');
}

async function solve() {
  const puzzle = currentPuzzle();
  const session = currentSession();
  if (session.solving || !session.saved.every(Boolean)) return;
  const revision = session.revision;
  stopPreview();
  cameraMessage = '';
  session.solving = true;
  session.message = '';
  render();
  try {
    const stickers = session.drafts.flat();
    const moves = await puzzle.solve(stickers);
    if (session.revision !== revision) return;
    const states = [stickers];
    for (const move of moves) {
      states.push(puzzle.apply(states.at(-1), move));
    }
    session.solution = { moves, states };
    session.step = 0;
  } catch (error) {
    if (session.revision === revision) {
      session.message = error.message || 'Could not solve this puzzle. Check the saved faces.';
    }
  } finally {
    if (session.revision === revision) session.solving = false;
    if (session === currentSession()) {
      render();
      if (session.solution) {
        ui['solution-heading'].focus({ preventScroll: true });
        ui['solution-panel'].scrollIntoView({ block: 'nearest' });
      }
    }
  }
}

function describeMove(token, puzzle) {
  const letter = token[0].toUpperCase();
  const suffix = token.slice(1);
  const turns = suffix === '2' ? '180°' : suffix === "'" ? '90° counterclockwise' : '90° clockwise';
  if (puzzle.size >= 4) {
    const { face, depths, kind, direction } = describeBigCubeMove(token, puzzle.size);
    const name = puzzle.details[face]?.name.toLowerCase();
    if (kind === 'rot') return `Rotate the whole cube ${direction}, as viewed from the ${name} face.`;
    if (kind === 'outer') return `Turn the ${name} face ${direction}, as viewed from that face.`;
    const layers = depths;
    if (kind === 'wide') {
      return `Turn the outer ${layers.length} layers together ${direction} as viewed from the ${name} face.`;
    }
    return `Turn ${layers.length === 1 ? 'layer' : 'layers'} ${layers.join(' and ')} from the ${name} face ${direction}, as viewed from that face.`;
  }
  if (puzzle.corners) {
    const corner = puzzle.corners[token.replace(/'$/, '')];
    const direction = token.endsWith("'") ? 'counterclockwise' : 'clockwise';
    return `Turn the ${corner} corner 120° ${direction}, looking straight at that corner.`;
  }
  if (puzzle.colors) {
    const face = token.match(/^[A-Z]+/)[0];
    const degrees = token.includes('2') ? 144 : 72;
    const direction = token.endsWith("'") ? 'counterclockwise' : 'clockwise';
    return `Turn ${faceName(puzzle, face).toLowerCase()} ${degrees}° ${direction}, as viewed from that face.`;
  }
  if (!puzzle.triangle) {
    const face = puzzle.details[letter].name.toLowerCase();
    return `Turn the ${face} face ${turns}, as viewed from directly in front of that face.`;
  }
  const tip = { U: 'top', L: 'left', R: 'right', B: 'rear' }[letter];
  const layer = token[0] === letter ? `the ${tip} section with its tip` : `only the small ${tip} tip`;
  const direction = suffix === "'" ? 'counterclockwise' : 'clockwise';
  return `Turn ${layer} one click ${direction} while looking straight at that tip.`;
}

function previewMoveFace(move, puzzle) {
  if (!move || puzzle.triangle || puzzle.corners) return 'F';
  if (puzzle.size >= 4) return describeBigCubeMove(move, puzzle.size).face ?? 'F';
  return move.match(/^[A-Z]+/)[0];
}

function renderSolution(puzzle, session) {
  const solution = session.solution;
  ui['solution-panel'].hidden = !solution;
  if (!solution) return;
  const { moves, states } = solution;
  const { step } = session;
  const done = step === moves.length;
  const token = moves[step];
  const shownFace = previewMoveFace(token, puzzle);
  const faceIndex = puzzle.faces.indexOf(shownFace);
  const faceArea = puzzle.area;
  ui['solution-heading'].textContent = 'Solution';
  ui['solution-heading'].tabIndex = -1;
  ui['solution-subtitle'].textContent = puzzle.name;
  ui['solution-count'].textContent = moves.length ? `${step} of ${moves.length} done` : '0 moves';
  ui['solution-current'].textContent = done ? 'Solved!' : token;
  ui['solution-description'].textContent = done
    ? (moves.length ? 'All moves are complete.' : 'The saved puzzle is already solved.')
    : describeMove(token, puzzle);
  const previewName = faceName(puzzle, shownFace);
  ui['solution-face-label'].textContent = previewName;
  ui['solution-face'].setAttribute('aria-label', done
    ? `Solved ${previewName.toLowerCase()}`
    : `${previewName} before move ${step + 1}`);
  renderStickers(ui['solution-face'], puzzle, shownFace, states[step].slice(faceIndex * faceArea, (faceIndex + 1) * faceArea));
  preserveFocus(ui['solution-moves'], 'data-step', () => {
    ui['solution-moves'].replaceChildren(...moves.map((move, index) => {
      const button = make('button', index < step ? 'is-complete' : '', move);
      button.dataset.step = index;
      button.setAttribute('aria-label', `Move ${index + 1}, ${move}`);
      if (index === step) button.setAttribute('aria-current', 'step');
      button.addEventListener('click', () => setStep(index));
      return button;
    }));
  });
  const moveList = ui['solution-moves'];
  const currentChip = moveList.querySelector('[aria-current="step"]');
  if (currentChip) {
    const top = currentChip.offsetTop;
    const bottom = top + currentChip.offsetHeight;
    if (top < moveList.scrollTop) moveList.scrollTop = top;
    if (bottom > moveList.scrollTop + moveList.clientHeight) moveList.scrollTop = bottom - moveList.clientHeight;
  }
  ui['solution-previous'].disabled = step === 0;
  ui['solution-next'].disabled = done;
  const nextLabel = step + 1 === moves.length ? 'Finish' : 'Next move';
  const nextText = [...ui['solution-next'].childNodes].find(node => node.nodeType === Node.TEXT_NODE);
  if (nextText) nextText.textContent = `${nextLabel} `;
}

function setStep(step) {
  const session = currentSession();
  if (!session.solution || step < 0 || step > session.solution.moves.length) return;
  session.step = step;
  renderSolution(currentPuzzle(), session);
}

function openHelp() {
  const puzzle = currentPuzzle();
  const help = ui['help-content'];
  let setup = 'Pick any side as the front and an adjacent side as the top. Use those references for every face and for the solution moves.';
  if (puzzle.triangle) setup = 'Pick any side as the front. Keep that same reference as you turn the puzzle to scan the other sides.';
  if (puzzle.diagonals) setup = 'Choose a front face and orient its corner wedges at top left and bottom right. Leave that orientation fixed as you identify the top and the other faces.';
  if (puzzle.colors) setup = 'Use face 1 as the top reference. Pick any side for face 1 and mark one adjacent face as face 2. With face 1 toward you, faces 2 to 6 run counterclockwise around it.';
  const steps = make('ol');
  for (const face of puzzle.faces) {
    const detail = puzzle.details[face];
    const row = make('li');
    row.append(make('strong', '', `${faceName(puzzle, face)}. `), detail.guide);
    steps.append(row);
  }
  help.replaceChildren(
    make('p', '', 'Use even light. Hold one face level with the guide, capture it, check the sticker colors and save the face. Manual mode uses the same face order.'),
    make('p', '', setup),
    steps,
  );
  ui['help-dialog'].showModal();
}

function reset() {
  if (hasStickers(currentSession())) confirmChange('reset', resetSession);
  else resetSession();
}

function hasStickers(session) {
  return session.drafts.some(stickers => stickers.some(Boolean));
}

function tryExample() {
  const session = currentSession();
  if (!session.isExample && hasStickers(session)) confirmChange('example', loadExample);
  else loadExample();
}

function confirmChange(kind, action) {
  const dialog = ui['reset-dialog'];
  const example = kind === 'example';
  const confirm = dialog.querySelector('.button-primary');
  pendingConfirmation = { kind, action };
  dialog.querySelector('h2').textContent = example ? 'Replace with an example?' : 'Reset puzzle?';
  dialog.querySelector('p').textContent = example
    ? 'The example will replace the stickers you entered for this puzzle.'
    : 'Any captured faces, edits, and solution steps will be cleared.';
  confirm.textContent = example ? 'Load example' : 'Reset puzzle';
  confirm.value = kind;
  dialog.returnValue = '';
  dialog.showModal();
}

function resetSession() {
  currentSession().revision++;
  sessions.delete(selectedPuzzle);
  stopPreview();
  mode = 'camera';
  cameraMessage = '';
  render();
}

function render() {
  const puzzle = currentPuzzle();
  const session = currentSession();
  for (const button of puzzleButtons) {
    button.setAttribute('aria-pressed', String(button.dataset.puzzle === selectedPuzzle));
  }
  renderCamera(puzzle, session);
  renderReview(puzzle, session);
  renderSolution(puzzle, session);
}

for (const button of puzzleButtons) {
  button.addEventListener('click', () => {
    if (selectedPuzzle === button.dataset.puzzle) return;
    stopPreview();
    selectedPuzzle = button.dataset.puzzle;
    cameraMessage = '';
    render();
  });
}
ui['camera-mode'].addEventListener('click', () => setMode('camera'));
ui['manual-mode'].addEventListener('click', () => setMode('manual'));
ui['camera-button'].addEventListener('click', toggleCamera);
ui['capture-button'].addEventListener('click', capture);
ui['example-button'].addEventListener('click', tryExample);
ui['save-face'].addEventListener('click', saveFace);
ui['solve-button'].addEventListener('click', solve);
ui['help-button'].addEventListener('click', openHelp);
ui['reset-button'].addEventListener('click', reset);
ui['reset-dialog'].addEventListener('close', () => {
  const confirmation = pendingConfirmation;
  pendingConfirmation = undefined;
  if (confirmation && ui['reset-dialog'].returnValue === confirmation.kind) confirmation.action();
});
ui['solution-previous'].addEventListener('click', () => setStep(currentSession().step - 1));
ui['solution-next'].addEventListener('click', () => setStep(currentSession().step + 1));
ui['solution-panel'].addEventListener('keydown', event => {
  if (event.altKey || event.metaKey || event.ctrlKey) return;
  if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
    event.preventDefault();
    setStep(currentSession().step + (event.key === 'ArrowRight' ? 1 : -1));
  }
});
ui['solution-back'].addEventListener('click', () => {
  currentSession().solution = null;
  renderSolution(currentPuzzle(), currentSession());
  ui['solve-button'].focus();
  ui['solve-button'].scrollIntoView({ block: 'nearest' });
});
window.addEventListener('pagehide', stopPreview);
window.addEventListener('pageshow', event => {
  if (event.persisted) renderCamera(currentPuzzle(), currentSession());
});
render();
