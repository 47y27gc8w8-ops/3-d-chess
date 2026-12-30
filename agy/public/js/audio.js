/**
 * Real Sample-Based Medieval Audio Engine for 3-D Chess
 * Plays genuine CC0 recorded wooden knocks, steel sword draws & clashes,
 * galloping horse hooves, medieval war-horns, crossbow shots, splintering oak,
 * iron portcullis slams, and catapult boulder crashes from ./audio/.
 */

const SAMPLE_FILES = {
  woodHit1: './audio/wood_hit_1.ogg',
  woodHit2: './audio/wood_hit_2.ogg',
  woodHit3: './audio/wood_hit_3.ogg',
  woodBreak1: './audio/wood_break_1.ogg',
  woodBreak2: './audio/wood_break_2.ogg',
  woodFall1: './audio/wood_fall_1.ogg',
  woodFall2: './audio/wood_fall_2.ogg',
  swordDraw: './audio/sword_draw.ogg',
  swordSwing1: './audio/sword_swing_1.ogg',
  swordSwing2: './audio/sword_swing_2.ogg',
  swordClash1: './audio/sword_clash_1.ogg',
  swordClash2: './audio/sword_clash_2.ogg',
  swordClash3: './audio/sword_clash_3.ogg',
  swordClash4: './audio/sword_clash_4.ogg',
  bladeSlice: './audio/blade_slice.wav',
  crossbow: './audio/crossbow.wav',
  metalHit1: './audio/metal_hit_1.ogg',
  metalHit2: './audio/metal_hit_2.ogg',
  portcullis: './audio/portcullis.ogg',
  rockHit: './audio/rock_hit.ogg',
  rockSmash: './audio/rock_smash.ogg',
  horseTrot: './audio/horse_trot.ogg',
  warHorn: './audio/war_horn.ogg',
};

const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

class SoundEngine {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    this.masterGain = null;
    this.buffers = new Map();
    this._loading = null;
  }

  _ensureContext() {
    if (!this.enabled) return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.78;
      this.masterGain.connect(this.ctx.destination);
      this._preloadAll();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  _preloadAll() {
    if (this._loading || !this.ctx) return;
    this._loading = Promise.all(
      Object.entries(SAMPLE_FILES).map(async ([key, url]) => {
        try {
          const resp = await fetch(url);
          if (!resp.ok) return;
          const arr = await resp.arrayBuffer();
          const decoded = await this.ctx.decodeAudioData(arr);
          this.buffers.set(key, decoded);
        } catch {
          // Ignore individual decode failure silently
        }
      })
    );
  }

  setEnabled(val) {
    this.enabled = !!val;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.enabled ? 0.78 : 0, this.ctx.currentTime, 0.03);
    }
  }

  /**
   * Play a decoded real-world audio sample with optional delay, volume, pitch & max duration.
   */
  _play(key, { volume = 0.85, rate = 1.0, delay = 0, offset = 0, duration = null, fadeOut = 0.12 } = {}) {
    const ctx = this._ensureContext();
    if (!ctx) return;
    const buf = this.buffers.get(key);
    if (!buf) {
      // If still preloading on very first click, play once ready
      if (this._loading) {
        this._loading.then(() => {
          const b2 = this.buffers.get(key);
          if (b2 && this.enabled) {
            this._triggerBuffer(b2, { volume, rate, delay: 0, offset, duration, fadeOut });
          }
        });
      }
      return;
    }
    this._triggerBuffer(buf, { volume, rate, delay, offset, duration, fadeOut });
  }

  _triggerBuffer(buf, { volume, rate, delay, offset, duration, fadeOut }) {
    if (!this.ctx || !this.enabled) return;
    const now = this.ctx.currentTime + delay;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = rate;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(volume, now);

    src.connect(gain);
    gain.connect(this.masterGain);

    if (duration !== null) {
      const end = now + duration;
      const fadeStart = Math.max(now, end - fadeOut);
      gain.gain.setValueAtTime(volume, fadeStart);
      gain.gain.linearRampToValueAtTime(0.001, end);
      src.start(now, offset, duration + 0.02);
    } else {
      src.start(now, offset);
    }
  }

  // --- BOARD & GAMEPLAY SOUNDS (REAL RECORDINGS) ---

  playSelect() {
    this._play('woodHit1', { volume: 0.42, rate: 1.28 + Math.random() * 0.08 });
  }

  playMove() {
    const key = pick(['woodHit1', 'woodHit2', 'woodHit3']);
    this._play(key, { volume: 0.78, rate: 0.94 + Math.random() * 0.12 });
  }

  playCastle() {
    this._play('woodHit2', { volume: 0.78, rate: 0.96 });
    this._play('woodHit3', { volume: 0.72, rate: 1.04, delay: 0.19 });
  }

  playCheck() {
    this._play('metalHit2', { volume: 0.72, rate: 0.85 });
    this._play('warHorn', { volume: 0.52, rate: 1.0, delay: 0.05, duration: 1.35, fadeOut: 0.35 });
  }

  playGameOver(isWin = true) {
    this._play('warHorn', {
      volume: 0.72,
      rate: isWin ? 1.05 : 0.82,
      duration: 2.1,
      fadeOut: 0.45,
    });
    this._play('metalHit2', { volume: 0.45, rate: 0.78, delay: 0.15 });
  }

  playPromote() {
    this._play('swordDraw', { volume: 0.65, rate: 1.05 });
    this._play('warHorn', { volume: 0.55, rate: 1.18, delay: 0.08, duration: 1.25, fadeOut: 0.35 });
  }

  // --- MEDIEVAL COMBAT & DUEL SOUNDS (REAL RECORDINGS) ---

  playSwordDraw() {
    this._play('swordDraw', { volume: 0.82, rate: 0.96 + Math.random() * 0.1 });
  }

  playSwordClash(pitchMult = 1.0) {
    const key = pick(['swordClash1', 'swordClash2', 'swordClash3', 'swordClash4']);
    this._play(key, { volume: 0.86, rate: pitchMult * (0.95 + Math.random() * 0.1) });
  }

  playDecapitate() {
    this._play('bladeSlice', { volume: 0.85, rate: 1.05 });
    this._play(pick(['swordClash1', 'swordClash3']), { volume: 0.72, rate: 0.92, delay: 0.04 });
    this._play('woodBreak1', { volume: 0.75, rate: 0.92, delay: 0.06 });
    // Severed wooden head tumbling & bouncing on the wooden chessboard
    this._play('woodFall1', { volume: 0.72, rate: 1.02, delay: 0.28 });
  }

  playShieldBash() {
    this._play('woodHit3', { volume: 0.9, rate: 0.78 });
    this._play('metalHit1', { volume: 0.68, rate: 0.88, delay: 0.02 });
  }

  playCrossbow() {
    this._play('crossbow', { volume: 0.9, rate: 1.0 });
  }

  playWoodSplinter() {
    this._play(pick(['woodBreak1', 'woodBreak2']), { volume: 0.9, rate: 0.95 + Math.random() * 0.1 });
    this._play('woodFall2', { volume: 0.65, rate: 1.05, delay: 0.16 });
  }

  playPortcullis() {
    this._play('portcullis', { volume: 0.95, rate: 0.88 });
    this._play('metalHit2', { volume: 0.75, rate: 0.76, delay: 0.05 });
  }

  playPawnCapture(phase = 'impact') {
    if (phase === 'windup') {
      this._play('swordSwing1', { volume: 0.75, rate: 1.0 });
      return;
    }
    this.playShieldBash();
  }

  playKnightCapture(phase = 'impact') {
    if (phase === 'windup') {
      // Real recorded horse hooves galloping!
      this._play('horseTrot', { volume: 0.85, rate: 1.22, offset: 0.1, duration: 0.85, fadeOut: 0.18 });
      return;
    }
    this.playWoodSplinter();
    this.playSwordClash(0.9);
  }

  playBishopCapture(phase = 'impact') {
    if (phase === 'windup') {
      this._play('swordSwing2', { volume: 0.8, rate: 0.82 });
      return;
    }
    this._play('metalHit2', { volume: 0.92, rate: 0.78 });
    this._play('woodBreak2', { volume: 0.82, rate: 0.88, delay: 0.04 });
    this._play('woodFall1', { volume: 0.65, rate: 0.96, delay: 0.22 });
  }

  playRookCapture(phase = 'impact') {
    if (phase === 'windup') {
      this._play('woodBreak2', { volume: 0.55, rate: 0.72, duration: 0.35, fadeOut: 0.1 });
      return;
    }
    this._play('rockSmash', { volume: 0.95, rate: 0.9 });
    this._play('woodBreak1', { volume: 0.75, rate: 0.85, delay: 0.06 });
  }

  playQueenCapture(phase = 'impact') {
    if (phase === 'windup') {
      this.playSwordDraw();
      return;
    }
    this.playDecapitate();
  }

  playKingCapture(phase = 'impact') {
    if (phase === 'windup') {
      this.playSwordDraw();
      this._play('warHorn', { volume: 0.58, rate: 0.95, duration: 0.85, fadeOut: 0.22 });
      return;
    }
    this.playDecapitate();
    this._play('metalHit2', { volume: 0.65, rate: 0.74, delay: 0.05 });
  }
}

export const soundEngine = new SoundEngine();
