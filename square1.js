import { cameraErrorMessage, sampleFace, startCamera, stopCamera } from './scanner.js';

const colors = {
  W: { name: 'White', css: '#edf1f4' },
  R: { name: 'Red', css: '#f47277' },
  G: { name: 'Green', css: '#60d6a5' },
  Y: { name: 'Yellow', css: '#f5ce4f' },
  O: { name: 'Orange', css: '#f4a268' },
  B: { name: 'Blue', css: '#6ea2f5' },
};
const defaultReference = { front: 'R', left: 'B', back: 'O', right: 'G', top: 'Y', bottom: 'W' };
const topSolved = [0, 1, 1, 2, 3, 3, 4, 5, 5, 6, 7, 7];
const bottomSolved = [9, 9, 8, 11, 11, 10, 13, 13, 12, 15, 15, 14];
const stickerNames = ['Layer', 'Side 1', 'Side 2'];
const sectorsOf = pieces => pieces.reduce((total, piece) => total + piece.width, 0);

function pieceDefinitions(reference) {
  if (new Set(Object.values(reference)).size !== 6) {
    throw new Error('Set six different colors in Color reference.');
  }
  const { top, bottom, front, left, back, right } = reference;
  const sides = [back, left, front, right];
  const definitions = sides.flatMap((color, index) => [
    { width: 1, stickers: [top, color] },
    { width: 2, stickers: [top, color, sides[(index + 1) % sides.length]] },
  ]);
  return definitions.concat([...sides].reverse().flatMap((color, index, ordered) => [
    { width: 1, stickers: [bottom, color] },
    { width: 2, stickers: [bottom, ordered.at(index - 1), color] },
  ]));
}

function pieceKey(stickers) {
  return stickers[0] + stickers.slice(1).sort().join('');
}

function isAligned(sectors) {
  return sectors[0] !== sectors[11] && sectors[5] !== sectors[6];
}

export function encodeSquare1(layers, reference, flipped) {
  const definitions = pieceDefinitions(reference);
  const byColor = new Map(definitions.map((piece, id) => [pieceKey(piece.stickers), id]));
  const seen = new Set();
  const encoded = layers.map((pieces, index) => {
    const name = index === 0 ? 'top' : 'bottom';
    if (sectorsOf(pieces) !== 12) throw new Error(`The ${name} layer must have exactly 12 sectors.`);
    const sectors = pieces.flatMap((piece, pieceIndex) => {
      const id = byColor.get(pieceKey(piece.stickers));
      if (id === undefined || definitions[id].width !== piece.width) {
        throw new Error(`Check the colors on ${name} piece ${pieceIndex + 1} and the color reference.`);
      }
      if (definitions[id].stickers.some((color, stickerIndex) => color !== piece.stickers[stickerIndex])) {
        throw new Error(`Read the side stickers of ${name} corner ${pieceIndex + 1} in counterclockwise order. Check the color reference if the order is correct.`);
      }
      if (seen.has(id)) throw new Error(`The colors on ${name} piece ${pieceIndex + 1} match a piece already entered.`);
      seen.add(id);
      return Array(piece.width).fill(id);
    });
    if (!isAligned(sectors)) throw new Error(`A corner on the ${name} layer crosses the cut. Check the piece order and widths.`);
    return sectors;
  });
  if (seen.size !== 16) throw new Error('Enter all 16 different pieces before solving.');
  return { top: encoded[0], bottom: encoded[1], flipped };
}

function rotate(sectors, turns) {
  const offset = ((turns % 12) + 12) % 12;
  return [...sectors.slice(offset), ...sectors.slice(0, offset)];
}

export function applySquare1Move(state, token) {
  const { top, bottom, flipped } = state;
  if (token === '/') {
    if (!isAligned(top) || !isAligned(bottom)) throw new Error('The two halves do not line up for a slash turn.');
    return { top: [...top.slice(0, 6), ...bottom.slice(0, 6)], bottom: [...top.slice(6), ...bottom.slice(6)], flipped: !flipped };
  }
  const [up, down] = token.match(/-?\d+/g).map(Number);
  return { top: rotate(top, up), bottom: rotate(bottom, down), flipped };
}

function isSolved({ top, bottom, flipped }) {
  return !flipped && top.every((piece, index) => piece === topSolved[index])
    && bottom.every((piece, index) => piece === bottomSolved[index]);
}

function piecesFromSectors(sectors, definitions) {
  return sectors.flatMap((piece, index) => index === 0 || sectors[index - 1] !== piece ? [definitions[piece]] : []);
}

function newDraft() {
  return { width: 1, stickers: [null, null] };
}

const button = (label, className, action) => {
  const element = document.createElement('button');
  element.type = 'button';
  element.textContent = label;
  element.className = className;
  element.addEventListener('click', action);
  return element;
};

function paintChip(element, color) {
  element.style.setProperty('--sticker', colors[color]?.css ?? '#2b3a50');
}

function layerGradient(sectors, bottom) {
  const slices = [];
  for (let start = 0; start < 12;) {
    const piece = sectors[start];
    let end = start + 1;
    while (end < 12 && sectors[end]?.id === piece?.id) end++;
    const angle = 360 - end * 30;
    const edge = 360 - start * 30;
    slices.unshift(`#0d1828 ${angle}deg ${angle + 1}deg`,
      `${colors[piece?.color]?.css ?? '#29384e'} ${angle + 1}deg ${edge}deg`);
    start = end;
  }
  return `conic-gradient(from ${bottom ? 180 : 0}deg, ${slices.join(', ')})`;
}

async function solveInWorker(state) {
  const tryWorker = () => new Promise((resolve, reject) => {
    if (typeof Worker !== 'function') {
      resolve(null);
      return;
    }

    let worker;
    try {
      worker = new Worker(new URL('./vendor/square1/worker.js', import.meta.url), { type: 'module' });
    } catch {
      resolve(null);
      return;
    }
    const fallback = event => {
      event?.preventDefault();
      worker.terminate();
      resolve(null);
    };
    worker.onerror = fallback;
    worker.onmessageerror = fallback;
    worker.onmessage = ({ data }) => {
      worker.terminate();
      if (data.error) reject(new Error(data.error));
      else resolve(data.moves);
    };
    try {
      worker.postMessage(state);
    } catch {
      fallback();
    }
  });
  const result = await tryWorker();
  if (result !== null) return result;
  const { solveSquare1Sectors } = await import('./vendor/square1/engine.js');
  return solveSquare1Sectors(state.top, state.bottom, state.flipped);
}

function attachSquare1() {
  const get = id => document.getElementById(id);
  const video = get('camera-video');
  const stage = get('sq-stage');
  const target = get('sq-target');
  const confirmDialog = get('sq-confirm-dialog');
  const solutionPanel = get('sq-solution');
  const reference = { ...defaultReference };
  const referenceInputs = new Map();
  let layers = [[], []];
  let layer = 0;
  let editIndex = null;
  let draft = newDraft();
  let activeSticker = 0;
  let middle = '';
  let mode = 'camera';
  let cameraLive = false;
  let cameraPending = false;
  let cameraGeneration = 0;
  let revision = 0;
  let solving = false;
  let solution = null;
  let step = 0;
  let confirmAction = null;

  const cameraStatus = message => presentFeedback(get('sq-camera-feedback'), message);
  const reviewStatus = message => presentFeedback(get('sq-review-feedback'), message);

  function presentFeedback(element, message) {
    element.textContent = message;
    element.hidden = !message;
  }

  function renderCamera() {
    stage.classList.toggle('is-live', cameraLive);
    stage.classList.toggle('is-starting', cameraPending);
    stage.classList.toggle('is-manual', mode === 'manual');
    get('sq-camera-mode').setAttribute('aria-pressed', String(mode === 'camera'));
    get('sq-manual-mode').setAttribute('aria-pressed', String(mode === 'manual'));
    get('sq-camera-state').textContent = cameraLive ? 'Camera live' : cameraPending ? 'Starting camera' : 'Camera off';
    get('sq-camera').textContent = cameraLive ? 'Stop camera' : cameraPending ? 'Cancel startup' : 'Start camera';
    get('sq-capture').hidden = !cameraLive;
    get('sq-scan-instruction').textContent = mode === 'manual'
      ? 'Select a sticker and choose its color from the palette.'
      : `Center the ${stickerNames[activeSticker].toLowerCase()} sticker in the guide and capture its color.`;
  }

  function invalidateSolution() {
    revision++;
    solving = false;
    solution = null;
    solutionPanel.hidden = true;
    reviewStatus('');
  }

  function selectPiece(index) {
    editIndex = index;
    draft = index === null
      ? newDraft()
      : { width: layers[layer][index].width, stickers: layers[layer][index].stickers.slice() };
    activeSticker = 0;
    reviewStatus('');
    renderEditor();
    renderPieces();
  }

  function setLayer(nextLayer) {
    if (layer === nextLayer) return;
    layer = nextLayer;
    selectPiece(null);
    render();
  }

  function renderPieces() {
    const pieces = layers[layer];
    const ring = get('sq-ring');
    const isBottom = layer === 1;
    const used = sectorsOf(pieces);
    ring.classList.toggle('is-bottom', isBottom);
    ring.style.background = layerGradient(pieces.flatMap((piece, id) =>
      Array(piece.width).fill({ color: piece.stickers[0], id })), isBottom);
    ring.setAttribute('aria-label', `${isBottom ? 'Bottom' : 'Top'} layer diagram, ${used} of 12 sectors entered`);
    get('sq-top').setAttribute('aria-pressed', String(!isBottom));
    get('sq-bottom').setAttribute('aria-pressed', String(isBottom));
    get('sq-count').textContent = `${used} of 12 sectors`;
    get('sq-total').textContent = `${layers[0].length + layers[1].length} of 16 pieces`;
    get('sq-orientation').textContent = isBottom
      ? 'Keep the left half left. Start at the near end of the cut, moving counterclockwise.'
      : 'Start at the far end of the cut. Enter pieces counterclockwise.';
    get('sq-add').disabled = used >= 12;
    const list = get('sq-pieces');
    list.replaceChildren();
    pieces.forEach((piece, index) => {
      const chip = button('', 'sq1-piece-chip', () => {
        selectPiece(index);
        get('sq-stickers').firstElementChild?.focus();
      });
      chip.setAttribute('aria-pressed', String(index === editIndex));
      chip.setAttribute('aria-label', `Edit ${piece.width === 2 ? 'corner' : 'edge'} ${index + 1}, ${piece.stickers.map(color => colors[color].name).join(', ')}`);
      for (const color of piece.stickers) {
        const swatch = document.createElement('span');
        paintChip(swatch, color);
        chip.append(swatch);
      }
      list.append(chip);
    });
  }

  function renderEditor() {
    get('sq-piece-title').textContent = editIndex === null ? 'Add a piece' : `Edit piece ${editIndex + 1}`;
    get('sq-edge').setAttribute('aria-pressed', String(draft.width === 1));
    get('sq-corner').setAttribute('aria-pressed', String(draft.width === 2));
    get('sq-corner-order').hidden = draft.width !== 2;
    get('sq-remove').hidden = editIndex === null || editIndex !== layers[layer].length - 1;
    get('sq-save').textContent = editIndex === null ? 'Add piece' : 'Save changes';
    get('sq-save').disabled = draft.stickers.includes(null);
    const stickers = get('sq-stickers');
    const focusedSticker = stickers.contains(document.activeElement);
    stickers.replaceChildren();
    draft.stickers.forEach((color, index) => {
      const field = button(stickerNames[index], '', () => {
        activeSticker = index;
        renderEditor();
      });
      field.setAttribute('aria-label', `${stickerNames[index]} sticker, ${colors[color]?.name ?? 'empty'}`);
      field.setAttribute('aria-pressed', String(index === activeSticker));
      const chip = document.createElement('span');
      chip.className = 'sq1-color';
      paintChip(chip, color);
      field.prepend(chip);
      stickers.append(field);
    });
    if (focusedSticker) stickers.children[activeSticker]?.focus();
    for (const swatch of get('sq-palette').children) {
      swatch.setAttribute('aria-pressed', String(draft.stickers[activeSticker] === swatch.dataset.color));
    }
    renderCamera();
  }

  function assignColor(color) {
    draft.stickers[activeSticker] = color;
    const next = draft.stickers.indexOf(null);
    if (next !== -1) activeSticker = next;
    reviewStatus('');
    renderEditor();
  }

  function changeWidth(width) {
    if (width === draft.width) return;
    draft.width = width;
    draft.stickers = Array.from({ length: width + 1 }, (_, index) => draft.stickers[index] ?? null);
    activeSticker = Math.min(activeSticker, width);
    renderEditor();
  }

  function validateWidths(pieces) {
    let cursor = 0;
    for (const piece of pieces) {
      const end = cursor + piece.width;
      if (cursor < 6 && end > 6) throw new Error('This corner would cross the cut. Check the piece width and read order.');
      if (end > 12) throw new Error('This layer already fills all 12 sectors.');
      cursor = end;
    }
  }

  function savePiece() {
    if (draft.stickers.includes(null)) return;
    const pieces = layers[layer].slice();
    const index = editIndex ?? pieces.length;
    pieces[index] = { width: draft.width, stickers: draft.stickers.slice() };
    try {
      validateWidths(pieces);
    } catch (error) {
      reviewStatus(error.message);
      return;
    }
    layers[layer] = pieces;
    const wasNew = editIndex === null;
    invalidateSolution();
    if (wasNew) selectPiece(null);
    if (sectorsOf(pieces) === 12 && layer === 0 && sectorsOf(layers[1]) < 12 && wasNew) {
      setLayer(1);
    } else {
      render();
    }
  }

  function removePiece() {
    if (editIndex === null || editIndex !== layers[layer].length - 1) return;
    layers[layer].pop();
    invalidateSolution();
    selectPiece(null);
    render();
  }

  function render() {
    renderPieces();
    renderEditor();
    const ready = layers.every(pieces => sectorsOf(pieces) === 12) && middle !== '';
    get('sq-equator').value = middle;
    get('sq-solve').disabled = !ready || solving;
    get('sq-solve').firstChild.textContent = solving ? 'Solving…' : 'Solve puzzle';
  }

  function stopPreview() {
    cameraGeneration++;
    cameraLive = false;
    cameraPending = false;
    stopCamera(video);
  }

  async function toggleCamera() {
    cameraStatus('');
    if (cameraPending || cameraLive) {
      stopPreview();
      renderCamera();
      return;
    }
    const generation = ++cameraGeneration;
    cameraPending = true;
    renderCamera();
    try {
      const stream = await startCamera(video);
      if (generation !== cameraGeneration) {
        stream.getTracks().forEach(track => track.stop());
        return;
      }
      cameraLive = true;
      for (const track of stream.getVideoTracks()) {
        track.addEventListener('ended', () => {
          if (generation !== cameraGeneration) return;
          stopPreview();
          cameraStatus('The camera disconnected. Start it again or enter colors manually.');
          renderCamera();
        });
      }
    } catch (error) {
      if (generation === cameraGeneration) cameraStatus(cameraErrorMessage(error));
    } finally {
      if (generation === cameraGeneration) {
        cameraPending = false;
        renderCamera();
      }
    }
  }

  function captureSticker() {
    try {
      const { colors: [color], confidence: [confidence] } = sampleFace(video, target, 1);
      assignColor(color);
      cameraStatus(confidence < 0.45
        ? `Detected ${colors[color].name.toLowerCase()}. Check the sticker color or retake it in even light.`
        : `Captured ${colors[color].name.toLowerCase()}.`);
    } catch (error) {
      cameraStatus(error.message);
    }
  }

  function setMode(nextMode) {
    if (nextMode === 'manual') stopPreview();
    mode = nextMode;
    cameraStatus('');
    renderCamera();
  }

  function solutionForMove(token) {
    if (token === '/') return 'Turn the right half 180° through the cut. Hold the left half still.';
    const angles = token.match(/-?\d+/g).map(Number);
    const instructions = angles.flatMap((angle, index) => {
      if (!angle) return [];
      const layerName = index === 0 ? 'top' : 'bottom';
      const direction = Math.abs(angle) === 6 ? '' : angle > 0 ? ' clockwise' : ' counterclockwise';
      return [`Turn the ${layerName} layer ${Math.abs(angle) * 30}°${direction} as viewed from the ${layerName}.`];
    });
    return instructions.join(' ');
  }

  function renderSolution() {
    solutionPanel.hidden = !solution;
    if (!solution) return;
    const { moves, states } = solution;
    const done = step === moves.length;
    get('sq-solution-count').textContent = `${step} of ${moves.length} done`;
    get('sq-current-move').textContent = done ? 'Solved' : moves[step];
    get('sq-move-guide').textContent = done ? 'Both layers and the middle are solved.' : solutionForMove(moves[step]);
    const state = states[step];
    const definitions = pieceDefinitions(reference);
    const setupRing = (key, name) => {
      const ring = get(`sq-solved-${key}`);
      ring.classList.toggle('is-bottom', key === 'bottom');
      ring.style.background = layerGradient(state[key].map(id => ({ id, color: definitions[id].stickers[0] })), key === 'bottom');
      ring.setAttribute('aria-label', `${name} layer before move ${Math.min(step + 1, moves.length)}`);
    };
    setupRing('top', 'Top');
    setupRing('bottom', 'Bottom');
    const list = get('sq-moves');
    const focusIndex = list.contains(document.activeElement) ? document.activeElement.dataset.step : null;
    list.replaceChildren(...moves.map((move, index) => {
      const choice = button(move, index < step ? 'is-complete' : '', () => goToStep(index, true));
      choice.dataset.step = index;
      choice.setAttribute('aria-label', `Move ${index + 1}, ${move}`);
      if (index === step) choice.setAttribute('aria-current', 'step');
      return choice;
    }));
    if (focusIndex !== null) list.children[focusIndex]?.focus({ preventScroll: true });
    get('sq-prev').disabled = step === 0;
    get('sq-next').disabled = done;
    get('sq-next').textContent = step === moves.length - 1 ? 'Finish' : 'Next move';
  }

  function goToStep(next, byList = false) {
    if (!solution || next < 0 || next > solution.moves.length) return;
    step = next;
    renderSolution();
    if (!byList && document.activeElement === document.body) get('sq-solution-title').focus();
  }

  async function solve() {
    let state;
    try {
      state = encodeSquare1(layers, reference, middle === 'different');
    } catch (error) {
      reviewStatus(error.message);
      return;
    }
    const generation = ++revision;
    stopPreview();
    solving = true;
    reviewStatus('');
    render();
    try {
      const moves = await solveInWorker(state);
      if (generation !== revision) return;
      const states = [state];
      for (const move of moves) states.push(applySquare1Move(states.at(-1), move));
      if (!isSolved(states.at(-1))) throw new Error('The solver could not verify its moves. Recheck the piece order and middle state.');
      solution = { moves, states };
      step = 0;
      renderSolution();
      get('sq-solution-title').focus({ preventScroll: true });
      solutionPanel.scrollIntoView({ block: 'nearest' });
    } catch (error) {
      if (generation === revision) reviewStatus(error.message);
    } finally {
      if (generation === revision) {
        solving = false;
        render();
      }
    }
  }

  function setReferenceDefaults() {
    Object.assign(reference, defaultReference);
    for (const [position, select] of referenceInputs) select.value = reference[position];
  }

  function loadExample() {
    stopPreview();
    setReferenceDefaults();
    // Apply a legal sequence with several shape-changing half turns.
    const exampleMoves = ['/', '(3,0)', '/', '(0,-3)', '/', '(-3,3)', '/'];
    const state = exampleMoves.reduce(applySquare1Move, { top: topSolved, bottom: bottomSolved, flipped: false });
    const definitions = pieceDefinitions(reference);
    layers = [piecesFromSectors(state.top, definitions), piecesFromSectors(state.bottom, definitions)];
    middle = state.flipped ? 'different' : 'same';
    layer = 0;
    invalidateSolution();
    selectPiece(null);
    render();
    reviewStatus('Example loaded. Select Solve puzzle to see the moves.');
  }

  function reset() {
    stopPreview();
    mode = 'camera';
    setReferenceDefaults();
    layers = [[], []];
    layer = 0;
    middle = '';
    invalidateSolution();
    cameraStatus('');
    selectPiece(null);
    render();
  }

  function replaceWith(action, title, message, label) {
    if (!layers.some(pieces => pieces.length) && !draft.stickers.some(Boolean)) {
      action();
      return;
    }
    confirmAction = action;
    get('sq-confirm-title').textContent = title;
    get('sq-confirm-message').textContent = message;
    get('sq-confirm').textContent = label;
    confirmDialog.returnValue = '';
    confirmDialog.showModal();
  }

  for (const [color, record] of Object.entries(colors)) {
    const swatch = button('', 'color-swatch', () => assignColor(color));
    swatch.dataset.color = color;
    swatch.title = record.name;
    swatch.setAttribute('aria-label', record.name);
    paintChip(swatch, color);
    get('sq-palette').append(swatch);
  }

  for (const position of Object.keys(reference)) {
    const label = document.createElement('label');
    label.textContent = position === 'top' || position === 'bottom'
      ? `Solved ${position}`
      : position[0].toUpperCase() + position.slice(1);
    const select = document.createElement('select');
    for (const [color, record] of Object.entries(colors)) select.add(new Option(record.name, color));
    select.value = reference[position];
    select.addEventListener('change', () => {
      reference[position] = select.value;
      invalidateSolution();
      render();
    });
    referenceInputs.set(position, select);
    label.append(select);
    get('sq-reference').append(label);
  }

  get('sq-camera-mode').addEventListener('click', () => setMode('camera'));
  get('sq-manual-mode').addEventListener('click', () => setMode('manual'));
  get('sq-camera').addEventListener('click', toggleCamera);
  get('sq-capture').addEventListener('click', captureSticker);
  get('sq-top').addEventListener('click', () => setLayer(0));
  get('sq-bottom').addEventListener('click', () => setLayer(1));
  get('sq-edge').addEventListener('click', () => changeWidth(1));
  get('sq-corner').addEventListener('click', () => changeWidth(2));
  get('sq-add').addEventListener('click', () => {
    selectPiece(null);
    get('sq-stickers').firstElementChild?.focus();
  });
  get('sq-save').addEventListener('click', savePiece);
  get('sq-remove').addEventListener('click', removePiece);
  get('sq-example').addEventListener('click', () => replaceWith(loadExample, 'Replace with an example?',
    'The example will replace the pieces you entered.', 'Load example'));
  get('sq-reset').addEventListener('click', () => replaceWith(reset, 'Reset Square-1?',
    'The pieces you entered will be cleared.', 'Reset'));
  get('sq-help').addEventListener('click', () => get('sq-help-dialog').showModal());
  get('sq-equator').addEventListener('change', event => {
    middle = event.target.value;
    invalidateSolution();
    render();
  });
  get('sq-solve').addEventListener('click', solve);
  get('sq-prev').addEventListener('click', () => goToStep(step - 1));
  get('sq-next').addEventListener('click', () => goToStep(step + 1));
  get('sq-back').addEventListener('click', () => {
    solutionPanel.hidden = true;
    get('sq-solve').focus();
  });
  confirmDialog.addEventListener('close', () => {
    const action = confirmAction;
    confirmAction = null;
    if (confirmDialog.returnValue === 'confirm') action?.();
  });
  window.addEventListener('pagehide', stopPreview);
  window.addEventListener('pageshow', event => {
    if (event.persisted) renderCamera();
  });
  render();
}

if (typeof document !== 'undefined') attachSquare1();
