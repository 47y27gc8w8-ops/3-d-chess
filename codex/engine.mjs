export const PAWN = 1, KNIGHT = 2, BISHOP = 3, ROOK = 4, UNICORN = 5, QUEEN = 6, KING = 7;
export const names = ['', 'Pawn', 'Knight', 'Bishop', 'Rook', 'Unicorn', 'Queen', 'King'];
export const letters = ['', 'P', 'N', 'B', 'R', 'U', 'Q', 'K'];
export const promotions = [QUEEN, ROOK, BISHOP, UNICORN, KNIGHT];
export const size = 125;
export const at = (file, rank, level) => file + rank * 5 + level * 25;
export const coords = i => [i % 5, Math.floor(i / 5) % 5, Math.floor(i / 25)];
export const cells = Array.from({length: size}, (_, i) => coords(i));
export const label = i => {
  const [x, r, l] = cells[i];
  return 'ABCDE'[l] + 'abcde'[x] + (r + 1);
};

const deltas = [-1, 0, 1].flatMap(x => [-1, 0, 1].flatMap(y => [-1, 0, 1].map(z => [x,y,z])))
  .filter(d => d.some(Boolean));
const knightDeltas = [];
for (let axis = 0; axis < 3; axis++) {
  for (let other = 0; other < 3; other++) {
    if (axis === other) continue;
    for (const one of [-1, 1]) for (const two of [-2, 2]) {
      const delta = [0,0,0];
      delta[axis] = one;
      delta[other] = two;
      knightDeltas.push(delta);
    }
  }
}
const offset = (origin, delta, steps = 1) => {
  const next = origin.map((v, axis) => v + delta[axis] * steps);
  return next.every(v => v >= 0 && v < 5) ? at(...next) : -1;
};
const geometry = cells.map(origin => {
  const rays = deltas.map(delta => {
    const squares = [];
    for (let step = 1; step < 5; step++) {
      const next = offset(origin, delta, step);
      if (next < 0) break;
      squares.push(next);
    }
    return {type: [0, ROOK, BISHOP, UNICORN][delta.filter(Boolean).length], squares};
  }).filter(ray => ray.squares.length);
  const steps = directions => directions.map(delta => offset(origin, delta)).filter(i => i >= 0);
  const pawns = [1,-1].map(d => ({
    walks: steps([[0,d,0],[0,0,d]]),
    takes: steps([[-1,d,0],[1,d,0],[-1,0,d],[1,0,d],[0,d,d]])
  }));
  return {rays, knights: steps(knightDeltas), pawns};
});
const sideIndex = side => side === 1 ? 0 : 1;
const promotionCell = (i, side) => {
  const edge = side === 1 ? 4 : 0;
  return cells[i][1] === edge && cells[i][2] === edge;
};

export function newGame() {
  const board = new Int8Array(size);
  const back = [ROOK, KNIGHT, KING, KNIGHT, ROOK];
  const inner = [BISHOP, UNICORN, QUEEN, BISHOP, UNICORN];
  for (let file = 0; file < 5; file++) {
    board[at(file,0,0)] = back[file];
    board[at(file,0,1)] = inner[file];
    board[at(file,4,4)] = -back[4-file];
    board[at(file,4,3)] = -inner[4-file];
    for (const l of [0,1]) board[at(file,1,l)] = PAWN;
    for (const l of [3,4]) board[at(file,3,l)] = -PAWN;
  }
  return {board, turn: 1, kings: [at(2,0,0), at(2,4,4)], quiet: 0};
}

export function attacked(board, square, bySide) {
  const g = geometry[square];
  for (const from of g.knights) if (board[from] === bySide * KNIGHT) return true;
  for (const from of g.pawns[sideIndex(-bySide)].takes) if (board[from] === bySide) return true;
  for (const {type, squares} of g.rays) {
    for (let i = 0; i < squares.length; i++) {
      const piece = board[squares[i]];
      if (!piece) continue;
      const enemy = piece * bySide;
      if (enemy === type || enemy === QUEEN || (i === 0 && enemy === KING)) return true;
      break;
    }
  }
  return false;
}
export const inCheck = (state, side = state.turn) => attacked(state.board, state.kings[sideIndex(side)], -side);

export function legalMoves(state, onlyFrom = -1, capturesOnly = false) {
  const {board, turn, kings} = state;
  const moves = [];
  const king = kings[sideIndex(turn)];
  for (let from = onlyFrom < 0 ? 0 : onlyFrom; from < (onlyFrom < 0 ? size : onlyFrom + 1); from++) {
    const piece = board[from];
    if (piece * turn <= 0) continue;
    const type = Math.abs(piece);
    const g = geometry[from];
    const add = to => {
      const capture = board[to];
      if (capture * turn > 0 || Math.abs(capture) === KING) return;
      const promote = type === PAWN && promotionCell(to, turn);
      if (capturesOnly && !capture && !promote) return;
      board[from] = 0;
      board[to] = piece;
      const safe = !attacked(board, type === KING ? to : king, -turn);
      board[from] = piece;
      board[to] = capture;
      if (!safe) return;
      if (promote) for (const promotion of promotions) moves.push({from, to, piece, capture, promotion});
      else moves.push({from, to, piece, capture, promotion: 0});
    };
    if (type === PAWN) {
      const {walks, takes} = g.pawns[sideIndex(turn)];
      for (const to of walks) if (!board[to]) add(to);
      for (const to of takes) if (board[to] * turn < 0) add(to);
    } else if (type === KNIGHT) {
      for (const to of g.knights) add(to);
    } else {
      for (const ray of g.rays) {
        if (type !== KING && type !== QUEEN && type !== ray.type) continue;
        for (const to of ray.squares) {
          add(to);
          if (type === KING || board[to]) break;
        }
      }
    }
  }
  return moves;
}

export function play(state, move) {
  const board = state.board.slice();
  const kings = state.kings.slice();
  board[move.from] = 0;
  board[move.to] = move.promotion ? move.promotion * state.turn : move.piece;
  if (Math.abs(move.piece) === KING) kings[sideIndex(state.turn)] = move.to;
  return {board, kings, turn: -state.turn, quiet: move.capture || Math.abs(move.piece) === PAWN ? 0 : state.quiet + 1};
}

export function positionKey(state) {
  return String.fromCharCode(state.turn + 40, ...state.board.map(piece => piece + 65));
}

export function moveRule(state) {
  if (state.quiet < 100) return 0;
  const armies = [[], []];
  for (const piece of state.board) {
    if (piece && Math.abs(piece) !== KING) armies[sideIndex(Math.sign(piece))].push(Math.abs(piece));
  }
  const extended = armies.some((army, i) => army.length && !armies[1-i].length &&
    army.every(type => type === ROOK || type === BISHOP || type === KNIGHT));
  const limit = extended ? 75 : 50;
  return state.quiet >= limit * 2 ? limit : 0;
}

export function outcome(state, moves = legalMoves(state)) {
  if (!moves.length) return inCheck(state)
    ? {winner: -state.turn, reason: 'Spacemate'} : {winner: 0, reason: 'Stalemate'};
  const limit = moveRule(state);
  if (limit) return {winner: 0, reason: limit === 75 ? '75-move rule' : '50-move rule'};
  return null;
}
