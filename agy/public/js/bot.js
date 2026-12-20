/**
 * 4-Tier Chess Bot Engine powered by Stockfish 10 Web Worker + Custom Easy AI
 *
 * Difficulties:
 * - easy   : "Really Dumb" (~300 Elo) — blunder-prone, chaotic, misses tactics
 * - normal : "Okay" (~1200 Elo) — casual club beginner/intermediate
 * - hard   : "Hard" (~1950 Elo) — strong tournament / Expert level
 * - ultra  : "Ultra Hard — GM/IM" (~2650+ Elo) — full-strength Stockfish 10
 */

export const DIFFICULTIES = {
  easy: {
    id: 'easy',
    label: 'Easy',
    tagline: 'Really Dumb (~300 Elo)',
    badgeColor: '#3ddc97',
  },
  normal: {
    id: 'normal',
    label: 'Normal',
    tagline: 'Okay (~1200 Elo)',
    badgeColor: '#5cb8ff',
  },
  hard: {
    id: 'hard',
    label: 'Hard',
    tagline: 'Hard (~1950 Elo)',
    badgeColor: '#ff9f43',
  },
  ultra: {
    id: 'ultra',
    label: 'Ultra Hard',
    tagline: 'GM / IM Level (2650+ Elo)',
    badgeColor: '#ff4757',
  },
};

const PIECE_VALUES = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 20000 };

export class BotEngine {
  constructor() {
    this.worker = null;
    this.ready = false;
    this.pendingResolve = null;
    this.searchId = 0;
    this._initWorker();
  }

  _initWorker() {
    try {
      this.worker = new Worker('./vendor/stockfish.js');
      this.worker.onmessage = (e) => {
        const line = typeof e.data === 'string' ? e.data : '';
        if (line === 'uciok') {
          this.worker.postMessage('isready');
        } else if (line === 'readyok') {
          this.ready = true;
        } else if (line.startsWith('bestmove ')) {
          const moveStr = line.split(' ')[1];
          if (this.pendingResolve) {
            const fn = this.pendingResolve;
            this.pendingResolve = null;
            fn(moveStr);
          }
        }
      };
      this.worker.onerror = (err) => {
        console.warn('Stockfish worker error; fallback AI will be used:', err);
        this.worker = null;
        this.ready = false;
      };
      this.worker.postMessage('uci');
    } catch (err) {
      console.warn('Could not spawn Stockfish worker; using JS fallback:', err);
      this.worker = null;
      this.ready = false;
    }
  }

  cancel() {
    this.searchId++;
    if (this.worker) {
      this.worker.postMessage('stop');
    }
    if (this.pendingResolve) {
      const fn = this.pendingResolve;
      this.pendingResolve = null;
      fn(null);
    }
  }

  /**
   * Compute a move for the current chess.js instance.
   * Returns a UCI string like 'e2e4' or 'e7e8q', or null if cancelled.
   */
  async getBestMove(chess, difficulty = 'normal') {
    const legalMoves = chess.moves({ verbose: true });
    if (legalMoves.length === 0) return null;

    const mySearchId = ++this.searchId;

    // EASY ("really dumb"): Intentionally chaotic, misses captures & plays silly moves!
    if (difficulty === 'easy') {
      await new Promise((r) => setTimeout(r, 380 + Math.random() * 280));
      if (mySearchId !== this.searchId) return null;
      return this._pickReallyDumbMove(chess, legalMoves);
    }

    // NORMAL ("okay"): Mix of very low-skill Stockfish + occasional slight inaccuracy
    if (difficulty === 'normal') {
      if (!this.worker) {
        await new Promise((r) => setTimeout(r, 420));
        if (mySearchId !== this.searchId) return null;
        return this._fallbackMinimaxMove(chess, 2, true);
      }
      // 22% chance of a slightly human casual move (e.g., decent but non-optimal)
      if (Math.random() < 0.22 && legalMoves.length > 3) {
        await new Promise((r) => setTimeout(r, 450));
        if (mySearchId !== this.searchId) return null;
        return this._pickOkayMove(chess, legalMoves);
      }
      return this._queryStockfish(chess, mySearchId, {
        skill: 2,
        limitStrength: false,
        searchCmd: 'go depth 3',
        minDelayMs: 380,
      });
    }

    // HARD ("hard"): Strong tournament / ~1950 Elo
    if (difficulty === 'hard') {
      if (!this.worker) {
        return this._fallbackMinimaxMove(chess, 3, false);
      }
      return this._queryStockfish(chess, mySearchId, {
        skill: 13,
        limitStrength: true,
        elo: 1950,
        searchCmd: 'go movetime 500',
        minDelayMs: 420,
      });
    }

    // ULTRA HARD ("GM/IM level"): Full Stockfish 10 strength (2650+ Elo)
    if (!this.worker) {
      return this._fallbackMinimaxMove(chess, 3, false);
    }
    return this._queryStockfish(chess, mySearchId, {
      skill: 20,
      limitStrength: false,
      searchCmd: 'go movetime 1150',
      minDelayMs: 500,
    });
  }

  _queryStockfish(chess, mySearchId, { skill, limitStrength, elo, searchCmd, minDelayMs }) {
    const fen = chess.fen();
    const start = performance.now();
    return new Promise((resolve) => {
      if (!this.worker) {
        resolve(this._fallbackMinimaxMove(chess, 2, false));
        return;
      }

      let settled = false;
      const finish = (val) => {
        if (settled) return;
        settled = true;
        clearTimeout(safetyTimer);
        resolve(val);
      };

      const safetyTimer = setTimeout(() => {
        if (!settled && mySearchId === this.searchId) {
          console.warn('Stockfish response timeout; using fallback search.');
          this.pendingResolve = null;
          finish(this._fallbackMinimaxMove(chess, 2, false));
        }
      }, 6000);

      const sendCommands = () => {
        if (mySearchId !== this.searchId) {
          finish(null);
          return;
        }
        this.pendingResolve = (uciMove) => {
          if (mySearchId !== this.searchId || !uciMove || uciMove === '(none)') {
            finish(null);
            return;
          }
          const elapsed = performance.now() - start;
          const wait = Math.max(0, minDelayMs - elapsed);
          if (wait > 0) {
            setTimeout(() => {
              finish(mySearchId === this.searchId ? uciMove : null);
            }, wait);
          } else {
            finish(uciMove);
          }
        };

        this.worker.postMessage('stop');
        this.worker.postMessage(`setoption name Skill Level value ${skill}`);
        if (limitStrength && elo) {
          this.worker.postMessage('setoption name UCI_LimitStrength value true');
          this.worker.postMessage(`setoption name UCI_Elo value ${elo}`);
        } else {
          this.worker.postMessage('setoption name UCI_LimitStrength value false');
        }
        this.worker.postMessage(`position fen ${fen}`);
        this.worker.postMessage(searchCmd);
      };

      if (this.ready) {
        sendCommands();
      } else {
        // Wait briefly for Stockfish initialization
        const waitReady = setInterval(() => {
          if (settled || mySearchId !== this.searchId) {
            clearInterval(waitReady);
            finish(null);
            return;
          }
          if (this.ready || !this.worker) {
            clearInterval(waitReady);
            if (!this.worker) {
              finish(this._fallbackMinimaxMove(chess, 2, false));
            } else {
              sendCommands();
            }
          }
        }, 50);
      }
    });
  }

  _moveToUci(m) {
    return `${m.from}${m.to}${m.promotion || ''}`;
  }

  /**
   * Really dumb AI (~300 Elo):
   * - Mostly makes random non-tactical moves (often ignoring captures or hanging pieces!)
   * - Only occasionally notices a capture (~20% of the time), and sometimes plays edge moves.
   */
  _pickReallyDumbMove(chess, legalMoves) {
    const quietMoves = legalMoves.filter((m) => !m.captured && !m.san.includes('#'));
    const captures = legalMoves.filter((m) => m.captured);

    // 78% chance: pick a completely random quiet move (misses free captures!)
    if (quietMoves.length > 0 && Math.random() < 0.78) {
      // Slightly prefer silly non-central moves (rim pawns, random king/rook shuffles)
      const pick = quietMoves[Math.floor(Math.random() * quietMoves.length)];
      return this._moveToUci(pick);
    }

    // 14% chance: pick a random capture (even a bad trade like Queen takes defended Pawn!)
    if (captures.length > 0 && Math.random() < 0.65) {
      const pick = captures[Math.floor(Math.random() * captures.length)];
      return this._moveToUci(pick);
    }

    // Fallback: completely random legal move
    const pick = legalMoves[Math.floor(Math.random() * legalMoves.length)];
    return this._moveToUci(pick);
  }

  /** Casual "okay" heuristic move for occasional Normal-mode humanization */
  _pickOkayMove(chess, legalMoves) {
    const scored = legalMoves.map((m) => {
      let score = (Math.random() - 0.5) * 45;
      if (m.captured) {
        score += (PIECE_VALUES[m.captured] || 100) - (PIECE_VALUES[m.piece] || 100) * 0.35;
      }
      if (m.san.includes('+')) score += 25;
      if (m.san.includes('#')) score += 10000;
      if (m.flags.includes('k') || m.flags.includes('q')) score += 45;
      // Encourage center squares
      if (['d4', 'd5', 'e4', 'e5', 'c4', 'c5', 'f3', 'c3', 'f6', 'c6'].includes(m.to)) {
        score += 22;
      }
      return { m, score };
    });
    scored.sort((a, b) => b.score - a.score);
    const pool = scored.slice(0, Math.min(3, scored.length));
    const chosen = pool[Math.floor(Math.random() * pool.length)].m;
    return this._moveToUci(chosen);
  }

  /** Lightweight alpha-beta fallback in case Web Workers are unavailable */
  _fallbackMinimaxMove(chess, depth = 2, noisy = false) {
    const legal = chess.moves({ verbose: true });
    if (legal.length === 0) return null;

    const evalBoard = (c) => {
      if (c.isCheckmate()) return c.turn() === 'w' ? -99999 : 99999;
      if (c.isDraw()) return 0;
      let total = 0;
      const b = c.board();
      for (let r = 0; r < 8; r++) {
        for (let f = 0; f < 8; f++) {
          const cell = b[r][f];
          if (!cell) continue;
          const v = PIECE_VALUES[cell.type] || 0;
          const centerBonus = (3.5 - Math.abs(f - 3.5)) * 4 + (3.5 - Math.abs(r - 3.5)) * 4;
          total += (cell.color === 'w' ? 1 : -1) * (v + centerBonus);
        }
      }
      return total;
    };

    const minimax = (c, d, alpha, beta, maximizing) => {
      if (d === 0 || c.isGameOver()) return evalBoard(c);
      const moves = c.moves();
      if (maximizing) {
        let best = -Infinity;
        for (const mv of moves) {
          c.move(mv);
          best = Math.max(best, minimax(c, d - 1, alpha, beta, false));
          c.undo();
          alpha = Math.max(alpha, best);
          if (beta <= alpha) break;
        }
        return best;
      } else {
        let best = Infinity;
        for (const mv of moves) {
          c.move(mv);
          best = Math.min(best, minimax(c, d - 1, alpha, beta, true));
          c.undo();
          beta = Math.min(beta, best);
          if (beta <= alpha) break;
        }
        return best;
      }
    };

    const maximizing = chess.turn() === 'w';
    let bestMove = legal[0];
    let bestVal = maximizing ? -Infinity : Infinity;
    for (const mv of legal) {
      chess.move(mv);
      let val = minimax(chess, depth - 1, -Infinity, Infinity, !maximizing);
      if (noisy) val += (Math.random() - 0.5) * 60;
      chess.undo();
      if (maximizing ? val > bestVal : val < bestVal) {
        bestVal = val;
        bestMove = mv;
      }
    }
    return this._moveToUci(bestMove);
  }
}
