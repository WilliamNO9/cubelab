const QUARTER_TURNS = [
  { face: 'U', source: [3, 0, 1, 2, 4, 5, 6, 7], twists: [0, 0, 0, 0, 0, 0, 0, 0] },
  { face: 'R', source: [4, 1, 2, 0, 7, 5, 6, 3], twists: [2, 0, 0, 1, 1, 0, 0, 2] },
  { face: 'F', source: [1, 5, 2, 3, 0, 4, 6, 7], twists: [1, 2, 0, 0, 2, 1, 0, 0] },
  { face: 'D', source: [0, 1, 2, 3, 5, 6, 7, 4], twists: [0, 0, 0, 0, 0, 0, 0, 0] },
  { face: 'L', source: [0, 2, 6, 3, 4, 1, 5, 7], twists: [0, 1, 2, 0, 0, 2, 1, 0] },
  { face: 'B', source: [0, 1, 3, 7, 4, 5, 2, 6], twists: [0, 0, 1, 2, 0, 0, 2, 1] },
];

const MOVE_SUFFIXES = ['', '2', "'"];
const MOVE_COUNT = QUARTER_TURNS.length * MOVE_SUFFIXES.length;
const PERMUTATION_COUNT = 40320;
const ORIENTATION_COUNT = 2187;
const CORNER_COUNT = 8;

let tables;

function permutationCoordinate(corners) {
  let coordinate = 0;
  for (let index = 0; index < CORNER_COUNT; index += 1) {
    let smaller = 0;
    for (let next = index + 1; next < CORNER_COUNT; next += 1) {
      if (corners[next] < corners[index]) smaller += 1;
    }
    coordinate = coordinate * (CORNER_COUNT - index) + smaller;
  }
  return coordinate;
}

function permutationFromCoordinate(coordinate) {
  const available = Array.from({ length: CORNER_COUNT }, (_, index) => index);
  const corners = new Uint8Array(CORNER_COUNT);
  for (let index = CORNER_COUNT - 1; index >= 0; index -= 1) {
    const radix = CORNER_COUNT - index;
    corners[index] = coordinate % radix;
    coordinate = Math.floor(coordinate / radix);
  }
  for (let index = 0; index < CORNER_COUNT; index += 1) {
    [corners[index]] = available.splice(corners[index], 1);
  }
  return corners;
}

function orientationCoordinate(corners) {
  let coordinate = 0;
  for (let index = 0; index < CORNER_COUNT - 1; index += 1) {
    coordinate = coordinate * 3 + corners[index];
  }
  return coordinate;
}

function orientationFromCoordinate(coordinate) {
  const corners = new Uint8Array(CORNER_COUNT);
  let total = 0;
  for (let index = CORNER_COUNT - 2; index >= 0; index -= 1) {
    corners[index] = coordinate % 3;
    total += corners[index];
    coordinate = Math.floor(coordinate / 3);
  }
  corners[CORNER_COUNT - 1] = (3 - (total % 3)) % 3;
  return corners;
}

function buildTransitions(count, decode, encode, isOrientation) {
  const transitions = new Uint16Array(count * MOVE_COUNT);
  const previous = new Uint8Array(CORNER_COUNT);
  const current = new Uint8Array(CORNER_COUNT);

  for (let coordinate = 0; coordinate < count; coordinate += 1) {
    const initial = decode(coordinate);
    for (let face = 0; face < QUARTER_TURNS.length; face += 1) {
      const { source, twists } = QUARTER_TURNS[face];
      previous.set(initial);
      for (let power = 0; power < MOVE_SUFFIXES.length; power += 1) {
        for (let corner = 0; corner < CORNER_COUNT; corner += 1) {
          const value = previous[source[corner]];
          current[corner] = isOrientation ? (value + twists[corner]) % 3 : value;
        }
        transitions[coordinate * MOVE_COUNT + face * MOVE_SUFFIXES.length + power] = encode(current);
        previous.set(current);
      }
    }
  }
  return transitions;
}

function buildDistances(count, transitions) {
  const distances = new Uint8Array(count).fill(255);
  const queue = new Uint16Array(count);
  let length = 1;
  distances[0] = 0;

  for (let index = 0; index < length; index += 1) {
    const coordinate = queue[index];
    for (let move = 0; move < MOVE_COUNT; move += 1) {
      const next = transitions[coordinate * MOVE_COUNT + move];
      if (distances[next] !== 255) continue;
      distances[next] = distances[coordinate] + 1;
      queue[length] = next;
      length += 1;
    }
  }
  return distances;
}

function buildTables() {
  const permutations = buildTransitions(
    PERMUTATION_COUNT, permutationFromCoordinate, permutationCoordinate, false,
  );
  const orientations = buildTransitions(
    ORIENTATION_COUNT, orientationFromCoordinate, orientationCoordinate, true,
  );
  return {
    permutations,
    orientations,
    permutationDistances: buildDistances(PERMUTATION_COUNT, permutations),
    orientationDistances: buildDistances(ORIENTATION_COUNT, orientations),
  };
}

// Corner order is URF, UFL, ULB, UBR, DFR, DLF, DBL, DRB.
export function solvePocket(cornerPermutation, cornerOrientation) {
  const permutation = permutationCoordinate(cornerPermutation);
  const orientation = orientationCoordinate(cornerOrientation);
  if (permutation === 0 && orientation === 0) return [];

  tables ??= buildTables();
  const { permutations, orientations, permutationDistances, orientationDistances } = tables;
  const path = [];

  function search(permutation, orientation, remaining, lastFace) {
    if (permutationDistances[permutation] > remaining || orientationDistances[orientation] > remaining) {
      return false;
    }
    if (remaining === 0) return permutation === 0 && orientation === 0;

    for (let face = 0; face < QUARTER_TURNS.length; face += 1) {
      // Adjacent opposite turns commute. Search one ordering of those turns.
      if (face === lastFace || face + 3 === lastFace) continue;
      for (let power = 0; power < MOVE_SUFFIXES.length; power += 1) {
        const move = face * MOVE_SUFFIXES.length + power;
        const nextPermutation = permutations[permutation * MOVE_COUNT + move];
        const nextOrientation = orientations[orientation * MOVE_COUNT + move];
        if (search(nextPermutation, nextOrientation, remaining - 1, face)) {
          path.push(QUARTER_TURNS[face].face + MOVE_SUFFIXES[power]);
          return true;
        }
      }
    }
    return false;
  }

  const minimumDepth = Math.max(permutationDistances[permutation], orientationDistances[orientation]);
  for (let depth = minimumDepth; depth <= 14; depth += 1) {
    if (search(permutation, orientation, depth, -1)) return path.reverse();
  }
  throw new Error('This corner arrangement could not be solved. Check the scanned sticker colors.');
}
