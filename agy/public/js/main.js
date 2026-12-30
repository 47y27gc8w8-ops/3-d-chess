/**
 * 3-D Chess — Main Application Controller
 * Connects FIDE Chess rules (chess.js), Three.js 3D Arena, 6 Unique Capture Animations,
 * 4-tier Stockfish Bot, Local 2-Player Hotseat, Clocks, Rules Viewer & Animation Showcase.
 */

import { Chess } from '../vendor/chess.js';
import { ChessBoard3D, squareToWorld } from './board3d.js';
import { AnimationController, CAPTURE_TITLES } from './animations.js';
import { BotEngine, DIFFICULTIES } from './bot.js';
import { soundEngine } from './audio.js';

const PIECE_UNICODE = {
  w: { k: '♔', q: '♕', r: '♖', b: '♗', n: '♘', p: '♙' },
  b: { k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟' },
};

const MATERIAL_PTS = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };

class ChessApp {
  constructor() {
    this.chess = new Chess();
    this.viewport = document.getElementById('viewport');
    this.board3d = new ChessBoard3D(this.viewport);
    this.animator = new AnimationController(this.board3d);
    this.bot = new BotEngine();

    // Game configuration
    this.mode = 'bot'; // 'bot' | 'pvp'
    this.difficulty = 'normal'; // 'easy' | 'normal' | 'hard' | 'ultra'
    this.humanColor = 'w'; // 'w' | 'b'
    this.autoFlipPvp = true;
    this.timeControl = 0; // seconds (0 = unlimited)
    this.timeIncrement = 0;

    // Runtime state
    this.selectedSquare = null;
    this.legalMovesForSelected = [];
    this.isAnimating = false;
    this.botThinking = false;
    this.gameOverManual = null; // { title, subtitle } for resign/draw/timeout
    this.pendingPromotion = null;
    this.clocks = { w: 0, b: 0 };
    this.clockInterval = null;
    this.bannerTimeout = null;
    this.inShowcase = false;

    this._cacheDom();
    this._bindEvents();
    this._wireBanner();
    this._loadRulesMarkdown();

    // Start with sidebar collapsed on mobile/narrow screens so the 3D board fills the screen
    if (window.innerWidth <= 900) {
      this.el.sidebar.classList.add('collapsed');
    }

    // Initial board sync & start
    this.startNewGame();
  }

  _cacheDom() {
    this.el = {
      modeBtns: document.querySelectorAll('[data-mode]'),
      diffBtns: document.querySelectorAll('[data-diff]'),
      sideBtns: document.querySelectorAll('[data-side]'),
      clockBtns: document.querySelectorAll('[data-clock]'),
      camBtns: document.querySelectorAll('[data-cam]'),
      botSection: document.getElementById('bot-settings'),
      pvpSection: document.getElementById('pvp-settings'),
      turnBadge: document.getElementById('turn-badge'),
      statusText: document.getElementById('status-text'),
      botThinkingBadge: document.getElementById('bot-thinking'),
      clockWhite: document.getElementById('clock-white'),
      clockBlack: document.getElementById('clock-black'),
      clockBar: document.getElementById('clock-bar'),
      capturedWhite: document.getElementById('captured-by-white'),
      capturedBlack: document.getElementById('captured-by-black'),
      advWhite: document.getElementById('adv-white'),
      advBlack: document.getElementById('adv-black'),
      moveList: document.getElementById('move-list'),
      btnNew: document.getElementById('btn-new-game'),
      btnUndo: document.getElementById('btn-undo'),
      btnDraw: document.getElementById('btn-offer-draw'),
      btnResign: document.getElementById('btn-resign'),
      btnSound: document.getElementById('btn-sound'),
      btnCinematics: document.getElementById('btn-cinematics'),
      btnSpeed: document.getElementById('btn-speed'),
      chkAutoFlip: document.getElementById('chk-auto-flip'),
      btnRules: document.getElementById('btn-rules'),
      btnShowcase: document.getElementById('btn-showcase'),
      btnToggleSidebar: document.getElementById('btn-toggle-sidebar'),
      sidebar: document.getElementById('sidebar'),
      // Overlays & modals
      captureBanner: document.getElementById('capture-banner'),
      captureBannerTitle: document.getElementById('capture-banner-title'),
      captureBannerSub: document.getElementById('capture-banner-sub'),
      promoModal: document.getElementById('promo-modal'),
      promoChoices: document.getElementById('promo-choices'),
      rulesModal: document.getElementById('rules-modal'),
      rulesBody: document.getElementById('rules-body'),
      btnCloseRules: document.getElementById('btn-close-rules'),
      showcaseBar: document.getElementById('showcase-bar'),
      btnCloseShowcase: document.getElementById('btn-close-showcase'),
      showcasePieceBtns: document.querySelectorAll('[data-showcase]'),
      gameoverOverlay: document.getElementById('gameover-overlay'),
      gameoverTitle: document.getElementById('gameover-title'),
      gameoverSub: document.getElementById('gameover-sub'),
      btnRematch: document.getElementById('btn-rematch'),
      btnDismissGameover: document.getElementById('btn-dismiss-gameover'),
    };
  }

  _wireBanner() {
    this.animator.onBanner = (title, subtitle, accentColor) => {
      this.el.captureBannerTitle.textContent = title;
      this.el.captureBannerSub.textContent = subtitle;
      this.el.captureBanner.style.setProperty('--accent', accentColor);
      this.el.captureBanner.classList.add('visible');
      clearTimeout(this.bannerTimeout);
      this.bannerTimeout = setTimeout(() => {
        this.el.captureBanner.classList.remove('visible');
      }, 1750);
    };
  }

  _bindEvents() {
    // Distinguish genuine tap/click vs orbit drag or multi-touch pinch on the 3D canvas
    let pointerDownPos = null;
    let activePointers = 0;
    const canvas = this.board3d.renderer.domElement;

    canvas.addEventListener('pointerdown', (e) => {
      activePointers++;
      if (activePointers > 1 || !e.isPrimary) {
        pointerDownPos = null;
        return;
      }
      pointerDownPos = { x: e.clientX, y: e.clientY, time: performance.now(), id: e.pointerId };
    });

    canvas.addEventListener('pointercancel', () => {
      activePointers = Math.max(0, activePointers - 1);
      pointerDownPos = null;
    });

    canvas.addEventListener('pointerup', (e) => {
      activePointers = Math.max(0, activePointers - 1);
      if (!pointerDownPos || pointerDownPos.id !== e.pointerId) return;
      const dist = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
      const elapsed = performance.now() - pointerDownPos.time;
      pointerDownPos = null;
      const maxDist = e.pointerType === 'touch' ? 16 : 8;
      if (dist < maxDist && elapsed < 500) {
        this._handleBoardClick(e.clientX, e.clientY);
      }
    });

    // Mode toggle (vs Bot / 2P Local)
    this.el.modeBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        this.mode = btn.dataset.mode;
        this.el.modeBtns.forEach((b) => b.classList.toggle('active', b === btn));
        this.el.botSection.classList.toggle('hidden', this.mode !== 'bot');
        this.el.pvpSection.classList.toggle('hidden', this.mode !== 'pvp');
        this.el.btnDraw.classList.toggle('hidden', this.mode !== 'pvp');
        this.startNewGame();
      });
    });

    // Difficulty buttons
    this.el.diffBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        this.difficulty = btn.dataset.diff;
        this.el.diffBtns.forEach((b) => b.classList.toggle('active', b === btn));
        this._updateStatusUI();
      });
    });

    // Play-as side selection (vs Bot)
    this.el.sideBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        const val = btn.dataset.side;
        this.el.sideBtns.forEach((b) => b.classList.toggle('active', b === btn));
        this.humanColor = val === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : val;
        this.startNewGame();
      });
    });

    // Clock presets
    this.el.clockBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        this.el.clockBtns.forEach((b) => b.classList.toggle('active', b === btn));
        const [mins, inc] = btn.dataset.clock.split('+').map(Number);
        this.timeControl = mins * 60;
        this.timeIncrement = inc || 0;
        this.startNewGame();
      });
    });

    // Camera presets
    this.el.camBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        this.board3d.setCameraPreset(btn.dataset.cam);
      });
    });

    // Auto-flip in 2P
    this.el.chkAutoFlip.addEventListener('change', () => {
      this.autoFlipPvp = this.el.chkAutoFlip.checked;
    });

    // Audio, cinematics & speed toggles
    this.el.btnSound.addEventListener('click', () => {
      const next = !soundEngine.enabled;
      soundEngine.setEnabled(next);
      this.el.btnSound.classList.toggle('active', next);
      this.el.btnSound.textContent = next ? 'SFX: On' : 'SFX: Off';
    });

    this.el.btnCinematics.addEventListener('click', () => {
      this.animator.cinematicCamera = !this.animator.cinematicCamera;
      this.el.btnCinematics.classList.toggle('active', this.animator.cinematicCamera);
      this.el.btnCinematics.textContent = this.animator.cinematicCamera ? 'Cam Zoom: On' : 'Cam Zoom: Off';
    });

    this.el.btnSpeed.addEventListener('click', () => {
      this.animator.speedMultiplier = this.animator.speedMultiplier === 1.0 ? 1.55 : 1.0;
      this.el.btnSpeed.textContent = this.animator.speedMultiplier === 1.0 ? 'Speed: 1x' : 'Speed: 1.5x';
    });

    // Game actions
    this.el.btnNew.addEventListener('click', () => {
      this.startNewGame();
      if (window.innerWidth <= 900) this.el.sidebar.classList.add('collapsed');
    });
    this.el.btnRematch.addEventListener('click', () => this.startNewGame());
    this.el.btnDismissGameover.addEventListener('click', () => {
      this.el.gameoverOverlay.classList.add('hidden');
    });
    this.el.btnUndo.addEventListener('click', () => this.undoMove());
    this.el.btnResign.addEventListener('click', () => this._handleResign());
    this.el.btnDraw.addEventListener('click', () => this._handleOfferDraw());

    // Sidebar toggle (for compact windows)
    this.el.btnToggleSidebar.addEventListener('click', () => {
      this.el.sidebar.classList.toggle('collapsed');
    });

    // Official Rules modal
    this.el.btnRules.addEventListener('click', () => {
      this.el.rulesModal.classList.remove('hidden');
    });
    this.el.btnCloseRules.addEventListener('click', () => {
      this.el.rulesModal.classList.add('hidden');
    });
    this.el.rulesModal.addEventListener('click', (e) => {
      if (e.target === this.el.rulesModal) this.el.rulesModal.classList.add('hidden');
    });

    // Capture Showcase Bar
    this.el.btnShowcase.addEventListener('click', () => {
      const opening = this.el.showcaseBar.classList.contains('hidden');
      this.el.showcaseBar.classList.toggle('hidden', !opening);
      this.el.btnShowcase.classList.toggle('active', opening);
    });
    this.el.btnCloseShowcase.addEventListener('click', () => {
      this.el.showcaseBar.classList.add('hidden');
      this.el.btnShowcase.classList.remove('active');
    });
    this.el.showcasePieceBtns.forEach((btn) => {
      btn.addEventListener('click', () => this.runCaptureShowcase(btn.dataset.showcase));
    });
  }

  startNewGame() {
    this.bot.cancel();
    this.chess.reset();
    this.selectedSquare = null;
    this.legalMovesForSelected = [];
    this.isAnimating = false;
    this.botThinking = false;
    this.gameOverManual = null;
    this.pendingPromotion = null;
    this.inShowcase = false;

    this.el.promoModal.classList.add('hidden');
    this.el.gameoverOverlay.classList.add('hidden');
    this.el.botThinkingBadge.classList.add('hidden');

    this.board3d.syncFromBoard(this.chess.board());
    this._refreshHighlights();
    this._resetClocks();
    this._updateAllUI();

    // Orient camera for starting perspective
    if (this.mode === 'bot' && this.humanColor === 'b') {
      this.board3d.setCameraPreset('black');
    } else {
      this.board3d.setCameraPreset('white');
    }

    // If Bot plays White, trigger bot's opening move
    if (this.mode === 'bot' && this.humanColor === 'b') {
      this._triggerBotTurn();
    }
  }

  _isHumanTurn() {
    if (this.gameOverManual || this.chess.isGameOver()) return false;
    if (this.mode === 'pvp') return true;
    return this.chess.turn() === this.humanColor;
  }

  _handleBoardClick(clientX, clientY) {
    if (this.isAnimating || this.botThinking || this.pendingPromotion || this.inShowcase) return;
    if (!this._isHumanTurn()) return;

    const sq = this.board3d.pickSquare(clientX, clientY);
    if (!sq) return;

    // 1. If a square is already selected, check if clicked square is a legal destination
    if (this.selectedSquare) {
      const matchingMoves = this.legalMovesForSelected.filter((m) => m.to === sq);
      if (matchingMoves.length > 0) {
        // Check if pawn promotion choice is needed
        if (matchingMoves.some((m) => m.flags.includes('p'))) {
          this._openPromotionModal(this.selectedSquare, sq, this.chess.turn());
          return;
        }
        this._executeMove(matchingMoves[0]);
        return;
      }
    }

    // 2. Otherwise select own piece on clicked square
    const piece = this.chess.get(sq);
    if (piece && piece.color === this.chess.turn()) {
      if (this.selectedSquare === sq) {
        this.selectedSquare = null;
        this.legalMovesForSelected = [];
      } else {
        this.selectedSquare = sq;
        this.legalMovesForSelected = this.chess.moves({ square: sq, verbose: true });
        soundEngine.playSelect();
      }
      this._refreshHighlights();
    } else {
      this.selectedSquare = null;
      this.legalMovesForSelected = [];
      this._refreshHighlights();
    }
  }

  _openPromotionModal(fromSq, toSq, color) {
    this.pendingPromotion = { from: fromSq, to: toSq, color };
    const options = [
      { type: 'q', name: 'Queen' },
      { type: 'r', name: 'Rook' },
      { type: 'b', name: 'Bishop' },
      { type: 'n', name: 'Knight' },
    ];
    this.el.promoChoices.innerHTML = '';
    for (const opt of options) {
      const btn = document.createElement('button');
      btn.className = 'promo-btn';
      btn.innerHTML = `<span class="promo-glyph">${PIECE_UNICODE[color][opt.type]}</span><span>${opt.name}</span>`;
      btn.addEventListener('click', () => {
        const req = this.pendingPromotion;
        this.pendingPromotion = null;
        this.el.promoModal.classList.add('hidden');
        const moveObj = this.chess
          .moves({ square: req.from, verbose: true })
          .find((m) => m.to === req.to && m.promotion === opt.type);
        if (moveObj) this._executeMove(moveObj);
      });
      this.el.promoChoices.appendChild(btn);
    }
    this.el.promoModal.classList.remove('hidden');
  }

  async _executeMove(moveInput) {
    this.isAnimating = true;
    this.selectedSquare = null;
    this.legalMovesForSelected = [];
    this._refreshHighlights();

    // Apply move on chess.js first to get exact flags/san/captured metadata
    const move = this.chess.move(moveInput);
    if (!move) {
      this.isAnimating = false;
      return;
    }

    // Add clock increment to the player who just moved
    if (this.timeControl > 0 && this.timeIncrement > 0) {
      this.clocks[move.color] += this.timeIncrement;
    }

    const attackerMesh = this.board3d.getPiece(move.from);
    const isCapture = move.flags.includes('c') || move.flags.includes('e');
    const isEnPassant = move.flags.includes('e');
    const isKingsideCastle = move.flags.includes('k');
    const isQueensideCastle = move.flags.includes('q');
    const isPromotion = move.flags.includes('p');

    if (isCapture && attackerMesh) {
      // Determine actual victim square (differs from move.to on En Passant!)
      const victimSq = isEnPassant ? move.to[0] + move.from[1] : move.to;
      const victimMesh = this.board3d.getPiece(victimSq);
      const victimColor = move.color === 'w' ? 'b' : 'w';

      // Remove victim from logical map right away (animation controller handles scene removal)
      if (victimMesh) {
        this.board3d.pieceMap.delete(victimSq);
      }
      this.board3d.setPieceSquare(move.from, move.to);

      if (victimMesh) {
        await this.animator.animateCapture({
          attackerMesh,
          attackerType: move.piece,
          victimMesh,
          victimType: move.captured || victimMesh.userData.pieceType,
          victimColor,
          landingSq: move.to,
          victimSq,
        });
      } else {
        await this.animator.animateQuietMove(attackerMesh, move.to, move.piece === 'n');
      }
    } else if ((isKingsideCastle || isQueensideCastle) && attackerMesh) {
      const rank = move.color === 'w' ? '1' : '8';
      const rookFrom = (isKingsideCastle ? 'h' : 'a') + rank;
      const rookTo = (isKingsideCastle ? 'f' : 'd') + rank;
      const rookMesh = this.board3d.getPiece(rookFrom);
      this.board3d.setPieceSquare(move.from, move.to);
      if (rookMesh) {
        this.board3d.setPieceSquare(rookFrom, rookTo);
        await this.animator.animateCastle(attackerMesh, move.to, rookMesh, rookTo);
      } else {
        await this.animator.animateQuietMove(attackerMesh, move.to, false);
      }
    } else if (attackerMesh) {
      this.board3d.setPieceSquare(move.from, move.to);
      await this.animator.animateQuietMove(attackerMesh, move.to, move.piece === 'n');
    }

    // Handle Pawn Promotion transformation swirl
    if (isPromotion) {
      await this.animator.animatePromotion(move.to, move.promotion || 'q', move.color);
    }

    // Safety sync check (guarantees 3D board always matches chess.js 100%)
    this._verifyBoardSync();

    this.isAnimating = false;
    this._refreshHighlights();
    this._updateAllUI();

    // Check / Checkmate / Draw audio & overlays
    if (this.chess.isGameOver()) {
      this._stopClock();
      this._showGameOver();
      return;
    }

    if (this.chess.inCheck()) {
      soundEngine.playCheck();
    }

    // Auto-flip camera in 2-Player Pass-and-Play mode
    if (this.mode === 'pvp' && this.autoFlipPvp) {
      setTimeout(() => {
        if (!this.isAnimating && !this.inShowcase) {
          this.board3d.setCameraPreset(this.chess.turn() === 'w' ? 'white' : 'black');
        }
      }, 280);
    }

    // Trigger Bot turn if applicable
    if (this.mode === 'bot' && this.chess.turn() !== this.humanColor) {
      this._triggerBotTurn();
    }
  }

  async _triggerBotTurn() {
    if (this.chess.isGameOver() || this.gameOverManual) return;
    this.botThinking = true;
    this.el.botThinkingBadge.classList.remove('hidden');

    const uci = await this.bot.getBestMove(this.chess, this.difficulty);

    this.botThinking = false;
    this.el.botThinkingBadge.classList.add('hidden');

    if (!uci || this.chess.isGameOver() || this.gameOverManual || this.inShowcase) return;

    const from = uci.slice(0, 2);
    const to = uci.slice(2, 4);
    const promotion = uci.length > 4 ? uci[4] : undefined;
    await this._executeMove({ from, to, promotion });
  }

  undoMove() {
    if (this.isAnimating || this.inShowcase) return;
    this.bot.cancel();
    this.botThinking = false;
    this.el.botThinkingBadge.classList.add('hidden');
    this.gameOverManual = null;
    this.el.gameoverOverlay.classList.add('hidden');

    if (this.chess.history().length === 0) return;

    // In vs-Bot mode, undo both bot's reply and human's last move so it's human's turn again
    if (this.mode === 'bot') {
      if (this.chess.turn() === this.humanColor && this.chess.history().length >= 2) {
        this.chess.undo();
        this.chess.undo();
      } else {
        this.chess.undo();
      }
    } else {
      this.chess.undo();
    }

    this.selectedSquare = null;
    this.legalMovesForSelected = [];
    this.board3d.syncFromBoard(this.chess.board());
    this._refreshHighlights();
    this._updateAllUI();
  }

  _handleResign() {
    if (this.chess.isGameOver() || this.gameOverManual || this.isAnimating) return;
    this.bot.cancel();
    const loser = this.mode === 'bot' ? this.humanColor : this.chess.turn();
    const winner = loser === 'w' ? 'Black' : 'White';
    this.gameOverManual = {
      title: `${winner} Wins!`,
      subtitle: `${loser === 'w' ? 'White' : 'Black'} resigned (FIDE Article 5.1.2).`,
    };
    this._stopClock();
    soundEngine.playGameOver(false);
    this._showGameOver();
  }

  _handleOfferDraw() {
    if (this.mode !== 'pvp' || this.chess.isGameOver() || this.gameOverManual || this.isAnimating) return;
    this.gameOverManual = {
      title: 'Draw by Agreement',
      subtitle: 'Both players agreed to a draw (½–½, FIDE Article 9.1).',
    };
    this._stopClock();
    soundEngine.playGameOver(false);
    this._showGameOver();
  }

  /**
   * Live 3D Showcase: lets the player immediately preview ANY of the 6 medieval piece captures
   * or any of the 8 bespoke piece-vs-piece matchup duels, then restores the real game state!
   * Accepts either a single piece ('p','n','b','r','q','k') or a matchup key ('b_x_n', 'q_x_q', etc.).
   */
  async runCaptureShowcase(key) {
    if (this.isAnimating || this.inShowcase) return;
    this.bot.cancel();
    this.botThinking = false;
    this.el.botThinkingBadge.classList.add('hidden');
    this.inShowcase = true;
    this.isAnimating = true;
    this.selectedSquare = null;
    this.legalMovesForSelected = [];

    // Clear board to a clean royal arena duel on center squares
    this.board3d.setHighlights({});
    for (const m of this.board3d.pieceMap.values()) {
      this.board3d.pieceGroup.remove(m);
    }
    this.board3d.pieceMap.clear();

    // Pick natural legal-looking attack squares per piece or special matchup
    const duelConfigs = {
      // 6 Signature Piece Captures (paired with a non-special victim so signature plays)
      p: { from: 'd4', to: 'e5', attacker: 'p', victim: 'p' },
      n: { from: 'c3', to: 'd5', attacker: 'n', victim: 'r' },
      b: { from: 'b2', to: 'f6', attacker: 'b', victim: 'q' },
      r: { from: 'd2', to: 'd6', attacker: 'r', victim: 'b' },
      q: { from: 'b4', to: 'f4', attacker: 'q', victim: 'n' },
      k: { from: 'd4', to: 'e5', attacker: 'k', victim: 'r' },
      // 8 Special Matchup Duels
      b_x_n: { from: 'b2', to: 'e5', attacker: 'b', victim: 'n' },
      n_x_n: { from: 'c3', to: 'd5', attacker: 'n', victim: 'n' },
      q_x_q: { from: 'c4', to: 'f4', attacker: 'q', victim: 'q' },
      p_x_q: { from: 'd4', to: 'e5', attacker: 'p', victim: 'q' },
      r_x_n: { from: 'd2', to: 'd6', attacker: 'r', victim: 'n' },
      n_x_q: { from: 'c3', to: 'd5', attacker: 'n', victim: 'q' },
      k_x_q: { from: 'd4', to: 'e5', attacker: 'k', victim: 'q' },
      b_x_r: { from: 'b2', to: 'f6', attacker: 'b', victim: 'r' },
    };
    const cfg = duelConfigs[key] || duelConfigs.q;

    const attackerMesh = this.board3d.spawnPieceAt(cfg.attacker, 'w', cfg.from);
    const victimMesh = this.board3d.spawnPieceAt(cfg.victim, 'b', cfg.to);
    this.board3d.pieceMap.delete(cfg.to);

    // Pause briefly so the duel is framed cleanly
    await new Promise((r) => setTimeout(r, 220));

    await this.animator.animateCapture({
      attackerMesh,
      attackerType: cfg.attacker,
      victimMesh,
      victimType: cfg.victim,
      victimColor: 'b',
      landingSq: cfg.to,
      victimSq: cfg.to,
    });

    await new Promise((r) => setTimeout(r, 420));

    // Restore exact real match board!
    this.board3d.syncFromBoard(this.chess.board());
    this._refreshHighlights();
    this.isAnimating = false;
    this.inShowcase = false;

    if (this.mode === 'bot' && !this.chess.isGameOver() && !this.gameOverManual && this.chess.turn() !== this.humanColor) {
      this._triggerBotTurn();
    }
  }

  _verifyBoardSync() {
    const b = this.chess.board();
    let mismatch = false;
    let count = 0;
    for (let r = 0; r < 8; r++) {
      for (let f = 0; f < 8; f++) {
        const cell = b[r][f];
        const sq = String.fromCharCode(97 + f) + (8 - r);
        const mesh = this.board3d.getPiece(sq);
        if (cell) {
          count++;
          if (!mesh || mesh.userData.pieceType !== cell.type || mesh.userData.color !== cell.color) {
            mismatch = true;
          }
        } else if (mesh) {
          mismatch = true;
        }
      }
    }
    if (mismatch || count !== this.board3d.pieceMap.size) {
      this.board3d.syncFromBoard(b);
    }
  }

  _findKingSquare(color) {
    const b = this.chess.board();
    for (let r = 0; r < 8; r++) {
      for (let f = 0; f < 8; f++) {
        const cell = b[r][f];
        if (cell && cell.type === 'k' && cell.color === color) {
          return String.fromCharCode(97 + f) + (8 - r);
        }
      }
    }
    return null;
  }

  _refreshHighlights() {
    const hist = this.chess.history({ verbose: true });
    const last = hist.length > 0 ? hist[hist.length - 1] : null;
    const checkSq = this.chess.inCheck() ? this._findKingSquare(this.chess.turn()) : null;

    this.board3d.setHighlights({
      selected: this.selectedSquare,
      legalMoves: this.legalMovesForSelected,
      lastMove: last ? { from: last.from, to: last.to } : null,
      checkSquare: checkSq,
    });
  }

  // --- CLOCKS ---

  _resetClocks() {
    this._stopClock();
    if (this.timeControl <= 0) {
      this.el.clockBar.classList.add('hidden');
      return;
    }
    this.clocks = { w: this.timeControl, b: this.timeControl };
    this.el.clockBar.classList.remove('hidden');
    this._renderClocks();

    this.clockInterval = setInterval(() => {
      if (this.isAnimating || this.inShowcase || this.chess.isGameOver() || this.gameOverManual) return;
      if (this.chess.history().length === 0) return; // Clock starts after White's 1st move
      const turn = this.chess.turn();
      this.clocks[turn] = Math.max(0, this.clocks[turn] - 1);
      this._renderClocks();
      if (this.clocks[turn] <= 0) {
        const winner = turn === 'w' ? 'Black' : 'White';
        this.gameOverManual = {
          title: `${winner} Wins on Time!`,
          subtitle: `${turn === 'w' ? 'White' : 'Black'} ran out of time (FIDE Article 6.9).`,
        };
        this._stopClock();
        this.bot.cancel();
        soundEngine.playGameOver(false);
        this._showGameOver();
      }
    }, 1000);
  }

  _stopClock() {
    if (this.clockInterval) {
      clearInterval(this.clockInterval);
      this.clockInterval = null;
    }
  }

  _renderClocks() {
    const fmt = (s) => {
      const m = Math.floor(s / 60);
      const rem = s % 60;
      return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
    };
    this.el.clockWhite.textContent = fmt(this.clocks.w);
    this.el.clockBlack.textContent = fmt(this.clocks.b);
    this.el.clockWhite.parentElement.classList.toggle('active', this.chess.turn() === 'w');
    this.el.clockBlack.parentElement.classList.toggle('active', this.chess.turn() === 'b');
    this.el.clockWhite.parentElement.classList.toggle('low', this.clocks.w <= 30);
    this.el.clockBlack.parentElement.classList.toggle('low', this.clocks.b <= 30);
  }

  // --- UI UPDATES ---

  _updateAllUI() {
    this._updateStatusUI();
    this._updateCapturedUI();
    this._updateMoveHistoryUI();
    if (this.timeControl > 0) this._renderClocks();
  }

  _updateStatusUI() {
    const turn = this.chess.turn();
    const turnName = turn === 'w' ? 'White' : 'Black';
    this.el.turnBadge.textContent = `${turnName} to Move`;
    this.el.turnBadge.className = `turn-pill ${turn === 'w' ? 'white' : 'black'}`;

    if (this.gameOverManual) {
      this.el.statusText.textContent = this.gameOverManual.title;
      return;
    }

    if (this.chess.isCheckmate()) {
      const winner = turn === 'w' ? 'Black' : 'White';
      this.el.statusText.textContent = `Checkmate! ${winner} wins.`;
    } else if (this.chess.isStalemate()) {
      this.el.statusText.textContent = 'Draw — Stalemate';
    } else if (this.chess.isThreefoldRepetition()) {
      this.el.statusText.textContent = 'Draw — Threefold Repetition';
    } else if (this.chess.isInsufficientMaterial()) {
      this.el.statusText.textContent = 'Draw — Insufficient Material';
    } else if (this.chess.isDraw()) {
      this.el.statusText.textContent = 'Draw — 50-Move Rule';
    } else if (this.chess.inCheck()) {
      this.el.statusText.textContent = `${turnName} King is in CHECK!`;
    } else if (this.mode === 'bot') {
      const diff = DIFFICULTIES[this.difficulty];
      this.el.statusText.textContent = `vs Bot · ${diff.label} (${diff.tagline})`;
    } else {
      this.el.statusText.textContent = '2 Players · Local Pass & Play';
    }
  }

  _updateCapturedUI() {
    const hist = this.chess.history({ verbose: true });
    const capturedByWhite = [];
    const capturedByBlack = [];
    let wPts = 0;
    let bPts = 0;

    for (const m of hist) {
      if (m.captured) {
        if (m.color === 'w') {
          capturedByWhite.push(m.captured);
          wPts += MATERIAL_PTS[m.captured] || 0;
        } else {
          capturedByBlack.push(m.captured);
          bPts += MATERIAL_PTS[m.captured] || 0;
        }
      }
    }

    const order = { q: 1, r: 2, b: 3, n: 4, p: 5 };
    capturedByWhite.sort((a, b) => order[a] - order[b]);
    capturedByBlack.sort((a, b) => order[a] - order[b]);

    this.el.capturedWhite.textContent = capturedByWhite.map((t) => PIECE_UNICODE.b[t]).join(' ') || '—';
    this.el.capturedBlack.textContent = capturedByBlack.map((t) => PIECE_UNICODE.w[t]).join(' ') || '—';

    const diff = wPts - bPts;
    this.el.advWhite.textContent = diff > 0 ? `+${diff}` : '';
    this.el.advBlack.textContent = diff < 0 ? `+${-diff}` : '';
  }

  _updateMoveHistoryUI() {
    const hist = this.chess.history();
    if (hist.length === 0) {
      this.el.moveList.innerHTML = '<div class="empty-moves">No moves played yet. Click a piece to begin.</div>';
      return;
    }

    let html = '';
    for (let i = 0; i < hist.length; i += 2) {
      const num = Math.floor(i / 2) + 1;
      const wMove = hist[i] || '';
      const bMove = hist[i + 1] || '';
      html += `<div class="move-row"><span class="move-num">${num}.</span><span class="move-san">${wMove}</span><span class="move-san">${bMove}</span></div>`;
    }
    this.el.moveList.innerHTML = html;
    this.el.moveList.scrollTop = this.el.moveList.scrollHeight;
  }

  _showGameOver() {
    let title = '';
    let sub = '';
    let isWin = false;

    if (this.gameOverManual) {
      title = this.gameOverManual.title;
      sub = this.gameOverManual.subtitle;
    } else if (this.chess.isCheckmate()) {
      const winnerColor = this.chess.turn() === 'w' ? 'b' : 'w';
      const winner = winnerColor === 'w' ? 'White' : 'Black';
      title = `Checkmate — ${winner} Wins!`;
      sub = 'Official FIDE Article 5.1.1: The opposing King has no legal escape.';
      isWin = this.mode === 'pvp' || winnerColor === this.humanColor;
      soundEngine.playGameOver(isWin);
    } else if (this.chess.isStalemate()) {
      title = 'Draw — Stalemate';
      sub = 'Official FIDE Article 5.2.1: No legal moves remain and the King is not in check.';
      soundEngine.playGameOver(false);
    } else if (this.chess.isThreefoldRepetition()) {
      title = 'Draw — Threefold Repetition';
      sub = 'Official FIDE Article 9.2: The exact same position occurred three times.';
      soundEngine.playGameOver(false);
    } else if (this.chess.isInsufficientMaterial()) {
      title = 'Draw — Insufficient Material';
      sub = 'Official FIDE Article 9.6: Neither player can deliver checkmate by any legal sequence.';
      soundEngine.playGameOver(false);
    } else {
      title = 'Draw — 50-Move Rule';
      sub = 'Official FIDE Article 9.3: 50 full moves completed without a pawn move or capture.';
      soundEngine.playGameOver(false);
    }

    this.el.gameoverTitle.textContent = title;
    this.el.gameoverSub.textContent = sub;
    this.el.gameoverOverlay.classList.remove('hidden');
  }

  // --- OFFICIAL RULES LOADER & SIMPLE MARKDOWN RENDERER ---

  async _loadRulesMarkdown() {
    try {
      const res = await fetch('/RULES.md');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const md = await res.text();
      this.el.rulesBody.innerHTML = this._renderMarkdown(md);
    } catch (err) {
      this.el.rulesBody.innerHTML = `<p>Could not load RULES.md (${err.message}). Open <code>RULES.md</code> in the project folder to read the official FIDE rules.</p>`;
    }
  }

  _renderMarkdown(md) {
    const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const inline = (s) =>
      esc(s)
        .replace(/\[([^\]]+)\]\((https?:\/\/[^)]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>')
        .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
        .replace(/\*([^*]+)\*/g, '<em>$1</em>')
        .replace(/`([^`]+)`/g, '<code>$1</code>');

    const lines = md.split('\n');
    let out = '';
    let inList = false;
    let inTable = false;

    const closeOpen = () => {
      if (inList) {
        out += '</ul>';
        inList = false;
      }
      if (inTable) {
        out += '</tbody></table>';
        inTable = false;
      }
    };

    for (let i = 0; i < lines.length; i++) {
      const raw = lines[i].trim();
      if (!raw) {
        closeOpen();
        continue;
      }
      if (raw === '---') {
        closeOpen();
        out += '<hr />';
        continue;
      }
      if (raw.startsWith('|')) {
        if (inList) {
          out += '</ul>';
          inList = false;
        }
        const cells = raw
          .slice(1, -1)
          .split('|')
          .map((c) => c.trim());
        // Skip markdown alignment separator row
        if (cells.every((c) => /^:?-+:?$/.test(c))) continue;
        if (!inTable) {
          inTable = true;
          out += '<table class="rules-table"><thead><tr>' + cells.map((c) => `<th>${inline(c)}</th>`).join('') + '</tr></thead><tbody>';
        } else {
          out += '<tr>' + cells.map((c) => `<td>${inline(c)}</td>`).join('') + '</tr>';
        }
        continue;
      }
      if (inTable) {
        out += '</tbody></table>';
        inTable = false;
      }
      if (raw.startsWith('# ')) {
        closeOpen();
        out += `<h1>${inline(raw.slice(2))}</h1>`;
      } else if (raw.startsWith('## ')) {
        closeOpen();
        out += `<h2>${inline(raw.slice(3))}</h2>`;
      } else if (raw.startsWith('### ')) {
        closeOpen();
        out += `<h3>${inline(raw.slice(4))}</h3>`;
      } else if (raw.startsWith('> ')) {
        closeOpen();
        out += `<blockquote>${inline(raw.slice(2))}</blockquote>`;
      } else if (/^[-*]\s+/.test(raw) || /^\d+\.\s+/.test(raw)) {
        if (!inList) {
          inList = true;
          out += '<ul>';
        }
        const content = raw.replace(/^([-*]|\d+\.)\s+/, '');
        out += `<li>${inline(content)}</li>`;
      } else {
        closeOpen();
        out += `<p>${inline(raw)}</p>`;
      }
    }
    closeOpen();
    return out;
  }
}

window.addEventListener('DOMContentLoaded', () => {
  window.chessApp = new ChessApp();
});
