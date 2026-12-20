import {PAWN, KNIGHT, BISHOP, ROOK, UNICORN, QUEEN, KING, cells, legalMoves, inCheck, play, moveRule, positionKey} from './engine.mjs';

export const values = [0, 100, 340, 385, 360, 155, 1120, 0];
export const levels = {
  easy: {depth: 1, ms: 100, noise: 420},
  normal: {depth: 2, ms: 450, noise: 25},
  hard: {depth: 4, ms: 1450, noise: 0},
  ultra: {depth: 8, ms: 4800, noise: 0}
};

const positionValue = cells.map(([x, r, l]) => {
  const central = 6 - Math.abs(x-2) - Math.abs(r-2) - Math.abs(l-2);
  return [0, 0, central * 10, central * 5, central * 4, central * 3, central * 3, central * 2];
});

export function evaluate(state) {
  let score = 0;
  let nonKing = 0;
  const threats = [0,0];
  for (let i = 0; i < state.board.length; i++) {
    const piece = state.board[i];
    if (!piece) continue;
    const type = Math.abs(piece);
    const side = Math.sign(piece);
    const [x, r, l] = cells[i];
    let positional = positionValue[i][type];
    if (type === PAWN) {
      const advancement = side === 1 ? r+l : 8-r-l;
      positional += advancement * 5 + Math.max(0, advancement-4) ** 2 * 8 + (2-Math.abs(x-2)) * 4;
    }
    if (type !== KING) {
      nonKing++;
      const enemy = cells[state.kings[side === 1 ? 1 : 0]];
      const distance = Math.max(Math.abs(x-enemy[0]), Math.abs(r-enemy[1]), Math.abs(l-enemy[2]));
      threats[side === 1 ? 0 : 1] += (4-distance) * (type === QUEEN ? 8 : 2);
    }
    score += side * (values[type] + positional);
  }
  score += threats[0] - threats[1];
  if (nonKing > 18) {
    score += (positionValue[state.kings[1]][KING] - positionValue[state.kings[0]][KING]) * 3;
  } else if (Math.abs(score) > 180) {
    const weaker = state.kings[score > 0 ? 1 : 0];
    const [a,b] = state.kings.map(i => cells[i]);
    const distance = Math.max(...a.map((value, axis) => Math.abs(value - b[axis])));
    score += Math.sign(score) * (40 - 3 * distance - positionValue[weaker][KING] * 2);
  }
  return score * state.turn;
}

const mate = 100000;
const timeout = Symbol('timeout');
const moveId = m => m.from * 1024 + m.to * 8 + m.promotion;
const complexityOrder = m => (m.capture ? 12000 + 10 * values[Math.abs(m.capture)] - values[Math.abs(m.piece)] : 0)
  + (m.promotion ? 11000 + values[m.promotion] : 0);

export function chooseMove(state, level = 'normal', previousKeys = [], random = Math.random) {
  const settings = levels[level] ?? levels.normal;
  const deadline = performance.now() + settings.ms;
  const root = legalMoves(state);
  if (!root.length) return null;
  if (settings.noise === 420 && random() < 0.78) return root[Math.floor(random() * root.length)];
  const table = new Map();
  const counts = new Map();
  for (const key of previousKeys) counts.set(key, (counts.get(key) ?? 0) + 1);
  const killers = [];
  const history = new Map();
  let nodes = 0;

  function order(moves, preferred, ply) {
    const score = m => {
      const id = moveId(m);
      return id === preferred ? 100000 : complexityOrder(m) + (id === killers[ply] ? 7000 : 0) + (history.get(id) ?? 0);
    };
    return moves.sort((a,b) => score(b) - score(a));
  }

  function search(pos, depth, alpha, beta, ply, remainingTactics = 3) {
    if ((++nodes & 127) === 0 && performance.now() > deadline) throw timeout;
    const key = positionKey(pos);
    const repeats = counts.get(key) ?? 0;
    if (moveRule(pos)) {
      return inCheck(pos) && !legalMoves(pos).length ? -mate + ply : 0;
    }
    const cached = repeats ? undefined : table.get(key);
    if (cached && cached.depth >= depth && depth > 0 && Math.abs(cached.score) < mate-100 &&
      (cached.flag === 0 || (cached.flag === 1 && cached.score >= beta) || (cached.flag === -1 && cached.score <= alpha))) {
      return cached.score;
    }
    const checked = inCheck(pos);
    const originalAlpha = alpha;
    if (depth <= 0) {
      const stand = evaluate(pos);
      if (!checked && remainingTactics > 0 && stand >= beta) return stand;
      const moves = legalMoves(pos, -1, !checked);
      if (!moves.length && (checked || !legalMoves(pos).length)) return checked ? -mate + ply : 0;
      if (repeats >= 2) return Math.max(0, stand);
      if (remainingTactics <= 0) return stand;
      if (!checked) alpha = Math.max(alpha, stand);
      counts.set(key, repeats + 1);
      for (const move of order(moves, -1, ply)) {
        const score = -search(play(pos, move), 0, -beta, -alpha, ply+1, remainingTactics-1);
        alpha = Math.max(alpha, score);
        if (alpha >= beta) break;
      }
      counts.set(key, repeats);
      return alpha;
    }
    const moves = legalMoves(pos);
    if (!moves.length) return checked ? -mate + ply : 0;
    counts.set(key, repeats + 1);
    let best = repeats >= 2 ? 0 : -Infinity;
    let preferred = -1;
    alpha = Math.max(alpha, best);
    for (const move of order(moves, cached?.move, ply)) {
      const score = -search(play(pos, move), depth-1, -beta, -alpha, ply+1);
      const id = moveId(move);
      if (score > best) {
        best = score;
        preferred = id;
      }
      alpha = Math.max(alpha, score);
      if (alpha >= beta) {
        if (!move.capture && !move.promotion) {
          killers[ply] = id;
          history.set(id, Math.min(5000, (history.get(id) ?? 0) + depth * depth));
        }
        break;
      }
    }
    counts.set(key, repeats);
    if (!repeats) table.set(key, {depth, score: best, move: preferred, flag: best <= originalAlpha ? -1 : best >= beta ? 1 : 0});
    return best;
  }

  let best = order(root, -1, 0)[0];
  let rootOrder = root;
  const noise = new Map(root.map(move => [move, (random() - .5) * settings.noise]));
  for (let depth = 1; depth <= settings.depth; depth++) {
    try {
      const results = [];
      let alpha = -Infinity;
      for (const move of rootOrder) {
        if (performance.now() > deadline) throw timeout;
        const jitter = noise.get(move);
        const score = -search(play(state, move), depth-1, -Infinity, -alpha + jitter, 1,
          level === 'easy' ? 0 : level === 'normal' ? 1 : 3) + jitter;
        results.push({move, score});
        alpha = Math.max(alpha, score);
      }
      results.sort((a,b) => b.score - a.score);
      best = results[0].move;
      rootOrder = results.map(r => r.move);
      if (results[0].score >= mate-100) break;
    } catch (error) {
      if (error !== timeout) throw error;
      break;
    }
  }
  return best;
}
