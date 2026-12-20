/**
 * Cinematic 3D Animation & Particle VFX System
 * Features 6 completely unique, multi-stage capture animations (one per chess piece type),
 * plus smooth quiet moves, knight hops, castling, and golden pawn promotion.
 */

import * as THREE from 'three';
import { squareToWorld, BOARD_Y } from './board3d.js';
import { soundEngine } from './audio.js';

const clamp01 = (v) => Math.max(0, Math.min(1, v));
const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);
const easeInCubic = (t) => t * t * t;
const easeInOutCubic = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const easeOutBack = (t) => {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
};

export const CAPTURE_TITLES = {
  p: { name: 'Vanguard Spear Lunge', color: '#4fe3ff' },
  n: { name: 'Phantom Meteor Slam', color: '#b47aff' },
  b: { name: 'Celestial Orbital Smite', color: '#ffd966' },
  r: { name: 'Siege Battering Ram', color: '#ff7a33' },
  q: { name: 'Royal Blade Vortex', color: '#ff4d94' },
  k: { name: 'Sovereign Thunderstrike', color: '#5cc8ff' },
};

export class AnimationController {
  constructor(board3d) {
    this.board = board3d;
    this.activeTasks = [];
    this.particles = [];
    this.debris = [];
    this.tempFx = [];
    this.speedMultiplier = 1.0;
    this.cinematicCamera = true;
    this.onBanner = null; // optional callback(title, subtitle, accentColor)

    this.board.onUpdate((dt) => this._tick(dt));
  }

  _tick(dt) {
    const scaledDt = dt * this.speedMultiplier;

    // Advance active scripted animations
    for (let i = this.activeTasks.length - 1; i >= 0; i--) {
      const task = this.activeTasks[i];
      task.elapsed += scaledDt;
      const done = task.update(task.elapsed, scaledDt);
      if (done) {
        this.activeTasks.splice(i, 1);
        task.resolve();
      }
    }

    // Update glowing sparks / stardust particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.age += dt;
      if (p.age >= p.life) {
        this.board.fxGroup.remove(p.mesh);
        p.mesh.geometry.dispose();
        p.mesh.material.dispose();
        this.particles.splice(i, 1);
        continue;
      }
      const ratio = p.age / p.life;
      p.vel.y += p.gravity * dt;
      if (p.swirl) {
        const dx = p.mesh.position.x - p.center.x;
        const dz = p.mesh.position.z - p.center.z;
        const angle = p.swirl * dt;
        const c = Math.cos(angle);
        const s = Math.sin(angle);
        p.mesh.position.x = p.center.x + dx * c - dz * s;
        p.mesh.position.z = p.center.z + dx * s + dz * c;
      }
      p.mesh.position.addScaledVector(p.vel, dt);
      if (p.bounce && p.mesh.position.y < 0.04) {
        p.mesh.position.y = 0.04;
        p.vel.y = Math.abs(p.vel.y) * 0.45;
        p.vel.x *= 0.8;
        p.vel.z *= 0.8;
      }
      const scale = Math.max(0.001, p.startScale * (1 - ratio * 0.85));
      p.mesh.scale.setScalar(scale);
      p.mesh.material.opacity = (1 - ratio) * p.startOpacity;
    }

    // Update 3D physics debris (shattered victim chunks)
    for (let i = this.debris.length - 1; i >= 0; i--) {
      const d = this.debris[i];
      d.age += dt;
      if (d.age >= d.life) {
        this.board.fxGroup.remove(d.mesh);
        d.mesh.geometry.dispose();
        d.mesh.material.dispose();
        this.debris.splice(i, 1);
        continue;
      }
      d.vel.y -= 16.5 * dt;
      d.mesh.position.addScaledVector(d.vel, dt);
      d.mesh.rotation.x += d.angVel.x * dt;
      d.mesh.rotation.y += d.angVel.y * dt;
      d.mesh.rotation.z += d.angVel.z * dt;
      if (d.mesh.position.y < d.halfSize) {
        d.mesh.position.y = d.halfSize;
        d.vel.y = Math.abs(d.vel.y) * 0.42;
        d.vel.x *= 0.76;
        d.vel.z *= 0.76;
        d.angVel.multiplyScalar(0.8);
      }
      const fadeStart = d.life * 0.65;
      if (d.age > fadeStart) {
        const f = 1 - (d.age - fadeStart) / (d.life - fadeStart);
        d.mesh.material.opacity = Math.max(0, f);
        d.mesh.scale.setScalar(Math.max(0.01, f));
      }
    }

    // Update temporary shockwave rings & flashes
    for (let i = this.tempFx.length - 1; i >= 0; i--) {
      const fx = this.tempFx[i];
      fx.age += dt;
      if (fx.age >= fx.life) {
        this.board.fxGroup.remove(fx.obj);
        if (fx.dispose) fx.dispose();
        this.tempFx.splice(i, 1);
        continue;
      }
      fx.update(fx.age / fx.life, dt);
    }
  }

  _runTask(updateFn) {
    return new Promise((resolve) => {
      this.activeTasks.push({ elapsed: 0, update: updateFn, resolve });
    });
  }

  // --- REUSABLE VFX SPAWNERS ---

  _spawnSparks(origin, count, colorHex, opts = {}) {
    const {
      speedMin = 2.0,
      speedMax = 6.5,
      upBias = 2.5,
      gravity = -9.5,
      size = 0.08,
      lifeMin = 0.45,
      lifeMax = 0.95,
      bounce = true,
      swirl = 0,
    } = opts;

    for (let i = 0; i < count; i++) {
      const geo = new THREE.OctahedronGeometry(size * (0.65 + Math.random() * 0.7), 0);
      const mat = new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 1,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.copy(origin).add(
        new THREE.Vector3((Math.random() - 0.5) * 0.35, Math.random() * 0.4, (Math.random() - 0.5) * 0.35)
      );
      this.board.fxGroup.add(mesh);

      const theta = Math.random() * Math.PI * 2;
      const spd = speedMin + Math.random() * (speedMax - speedMin);
      const vel = new THREE.Vector3(
        Math.cos(theta) * spd,
        upBias + Math.random() * (speedMax * 0.75),
        Math.sin(theta) * spd
      );
      this.particles.push({
        mesh,
        vel,
        gravity,
        age: 0,
        life: lifeMin + Math.random() * (lifeMax - lifeMin),
        startScale: 1,
        startOpacity: 1,
        bounce,
        swirl,
        center: origin.clone(),
      });
    }
  }

  _spawnDebris(origin, victimColor, count, impulseDir = null, opts = {}) {
    const { speed = 4.8, upSpeed = 5.4, accentGlow = null, chunkScale = 1.0 } = opts;
    const baseColor = victimColor === 'w' ? '#ece2ce' : '#262b36';
    const trimColor = victimColor === 'w' ? '#dfba59' : '#cf7948';

    for (let i = 0; i < count; i++) {
      const isTrim = i % 4 === 0;
      const sx = (0.09 + Math.random() * 0.13) * chunkScale;
      const sy = (0.08 + Math.random() * 0.14) * chunkScale;
      const sz = (0.09 + Math.random() * 0.13) * chunkScale;
      const geo = i % 3 === 0 ? new THREE.DodecahedronGeometry(sx * 0.85, 0) : new THREE.BoxGeometry(sx, sy, sz);
      const mat = new THREE.MeshStandardMaterial({
        color: isTrim ? trimColor : baseColor,
        roughness: isTrim ? 0.25 : 0.35,
        metalness: isTrim ? 0.82 : 0.12,
        emissive: accentGlow ? new THREE.Color(accentGlow) : new THREE.Color(0x000000),
        emissiveIntensity: accentGlow ? 0.7 : 0,
        transparent: true,
        opacity: 1,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.castShadow = true;
      mesh.position.set(
        origin.x + (Math.random() - 0.5) * 0.42,
        origin.y + 0.2 + Math.random() * 0.9,
        origin.z + (Math.random() - 0.5) * 0.42
      );
      this.board.fxGroup.add(mesh);

      const theta = Math.random() * Math.PI * 2;
      const radial = (0.5 + Math.random() * 0.9) * speed;
      const vel = new THREE.Vector3(
        Math.cos(theta) * radial,
        upSpeed * (0.5 + Math.random() * 0.8),
        Math.sin(theta) * radial
      );
      if (impulseDir) {
        vel.addScaledVector(impulseDir, speed * (0.7 + Math.random() * 0.7));
      }

      this.debris.push({
        mesh,
        vel,
        angVel: new THREE.Vector3(
          (Math.random() - 0.5) * 14,
          (Math.random() - 0.5) * 14,
          (Math.random() - 0.5) * 14
        ),
        halfSize: Math.min(sx, sy, sz) * 0.5,
        age: 0,
        life: 1.05 + Math.random() * 0.55,
      });
    }
  }

  _spawnShockwaveRing(pos, colorHex, maxRadius = 2.4, life = 0.55, yOffset = 0.05) {
    const geo = new THREE.RingGeometry(0.18, 0.34, 42);
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(pos.x, pos.y + yOffset, pos.z);
    this.board.fxGroup.add(mesh);

    this.tempFx.push({
      obj: mesh,
      age: 0,
      life,
      update: (t) => {
        const s = 0.4 + easeOutCubic(t) * (maxRadius / 0.3);
        mesh.scale.set(s, s, 1);
        mat.opacity = (1 - t) * 0.92;
      },
      dispose: () => {
        geo.dispose();
        mat.dispose();
      },
    });
  }

  _spawnFlashLight(pos, colorHex, intensity = 28, life = 0.45) {
    const light = new THREE.PointLight(colorHex, intensity, 12, 1.6);
    light.position.copy(pos).add(new THREE.Vector3(0, 1.0, 0));
    this.board.fxGroup.add(light);
    this.tempFx.push({
      obj: light,
      age: 0,
      life,
      update: (t) => {
        light.intensity = intensity * Math.pow(1 - t, 1.8);
      },
      dispose: () => {},
    });
  }

  _spawnSlashArc(center, colorHex, rotX, rotY, rotZ, life = 0.38) {
    const geo = new THREE.RingGeometry(0.45, 0.95, 28, 1, 0, Math.PI * 1.15);
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(center).add(new THREE.Vector3(0, 0.72, 0));
    mesh.rotation.set(rotX, rotY, rotZ);
    this.board.fxGroup.add(mesh);

    this.tempFx.push({
      obj: mesh,
      age: 0,
      life,
      update: (t) => {
        mesh.rotation.z += 0.24;
        const s = 0.65 + easeOutCubic(t) * 1.15;
        mesh.scale.setScalar(s);
        mat.opacity = (1 - t) * 0.95;
      },
      dispose: () => {
        geo.dispose();
        mat.dispose();
      },
    });
  }

  _createLightningBolt(startVec, endVec, colorHex = '#7ce4ff', branches = 2) {
    const group = new THREE.Group();
    const buildSegment = (a, b, jitter, radius) => {
      const pts = [];
      const steps = 11;
      for (let i = 0; i <= steps; i++) {
        const f = i / steps;
        const p = new THREE.Vector3().lerpVectors(a, b, f);
        if (i > 0 && i < steps) {
          p.x += (Math.random() - 0.5) * jitter;
          p.z += (Math.random() - 0.5) * jitter;
        }
        pts.push(p);
      }
      const curve = new THREE.CatmullRomCurve3(pts);
      const geo = new THREE.TubeGeometry(curve, 20, radius, 6, false);
      const mat = new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.96,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      group.add(new THREE.Mesh(geo, mat));
      return pts;
    };

    const mainPts = buildSegment(startVec, endVec, 1.35, 0.085);
    // White-hot inner core
    const coreCurve = new THREE.CatmullRomCurve3(mainPts);
    const coreGeo = new THREE.TubeGeometry(coreCurve, 20, 0.036, 5, false);
    const coreMat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 1,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    group.add(new THREE.Mesh(coreGeo, coreMat));

    // Forked side branches
    for (let b = 0; b < branches; b++) {
      const idx = 3 + Math.floor(Math.random() * 5);
      const from = mainPts[idx];
      const to = from.clone().add(new THREE.Vector3((Math.random() - 0.5) * 2.2, -2.5 - Math.random() * 2, (Math.random() - 0.5) * 2.2));
      to.y = Math.max(0.05, to.y);
      buildSegment(from, to, 0.65, 0.04);
    }

    return group;
  }

  _disposeGroup(grp) {
    grp.traverse((obj) => {
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) {
        if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
        else obj.material.dispose();
      }
    });
  }

  // --- STANDARD MOVE / CASTLING / PROMOTION ---

  async animateQuietMove(pieceMesh, toSq, isKnight = false) {
    const fromPos = pieceMesh.position.clone();
    const toPos = squareToWorld(toSq);
    const duration = isKnight ? 0.44 : 0.32;
    const peakHeight = isKnight ? 1.75 : 0.28;

    await this._runTask((elapsed) => {
      const t = clamp01(elapsed / duration);
      const e = easeInOutCubic(t);
      pieceMesh.position.lerpVectors(fromPos, toPos, e);
      pieceMesh.position.y = BOARD_Y + Math.sin(t * Math.PI) * peakHeight;
      if (t >= 1) {
        pieceMesh.position.copy(toPos);
        return true;
      }
      return false;
    });
    soundEngine.playMove();
  }

  async animateCastle(kingMesh, kingToSq, rookMesh, rookToSq) {
    const kFrom = kingMesh.position.clone();
    const kTo = squareToWorld(kingToSq);
    const rFrom = rookMesh.position.clone();
    const rTo = squareToWorld(rookToSq);
    const duration = 0.55;

    soundEngine.playCastle();
    await this._runTask((elapsed) => {
      const t = clamp01(elapsed / duration);
      const e = easeInOutCubic(t);
      kingMesh.position.lerpVectors(kFrom, kTo, e);
      kingMesh.position.y = BOARD_Y + Math.sin(t * Math.PI) * 0.2;

      const rt = clamp01((elapsed - 0.06) / (duration - 0.06));
      const re = easeInOutCubic(rt);
      rookMesh.position.lerpVectors(rFrom, rTo, re);
      rookMesh.position.y = BOARD_Y + Math.sin(rt * Math.PI) * 1.15;

      if (t >= 1 && rt >= 1) {
        kingMesh.position.copy(kTo);
        rookMesh.position.copy(rTo);
        return true;
      }
      return false;
    });
    this._spawnShockwaveRing(kTo, '#f2cc66', 1.4, 0.45);
  }

  async animatePromotion(sq, newType, color) {
    const pos = squareToWorld(sq);
    soundEngine.playPromote();
    this._spawnFlashLight(pos, '#ffe07a', 26, 0.7);
    this._spawnShockwaveRing(pos, '#ffd452', 2.2, 0.65);
    this._spawnSparks(pos.clone().add(new THREE.Vector3(0, 0.4, 0)), 36, '#ffe17d', {
      speedMin: 0.6,
      speedMax: 2.2,
      upBias: 3.5,
      gravity: 1.5,
      size: 0.08,
      bounce: false,
      swirl: 6.5,
    });

    const beamGeo = new THREE.CylinderGeometry(0.42, 0.52, 8.5, 24, 1, true);
    const beamMat = new THREE.MeshBasicMaterial({
      color: '#ffdf78',
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const beam = new THREE.Mesh(beamGeo, beamMat);
    beam.position.set(pos.x, 4.25, pos.z);
    this.board.fxGroup.add(beam);

    let swapped = false;
    await this._runTask((elapsed) => {
      const t = clamp01(elapsed / 0.65);
      beam.rotation.y += 0.14;
      beamMat.opacity = Math.sin(t * Math.PI) * 0.65;
      beam.scale.set(1 - t * 0.4, 1, 1 - t * 0.4);
      if (t >= 0.45 && !swapped) {
        swapped = true;
        this.board.spawnPieceAt(newType, color, sq);
      }
      if (t >= 1) {
        this.board.fxGroup.remove(beam);
        beamGeo.dispose();
        beamMat.dispose();
        return true;
      }
      return false;
    });
  }

  // =========================================================================
  // THE 6 UNIQUE CINEMATIC CAPTURE ANIMATIONS
  // =========================================================================

  /**
   * Play the bespoke capture sequence based on the attacking piece's type!
   * Handles both standard captures and en passant (victimSquare !== landingSquare).
   */
  async animateCapture({ attackerMesh, attackerType, victimMesh, victimColor, landingSq, victimSq }) {
    const startPos = attackerMesh.position.clone();
    const victimPos = squareToWorld(victimSq);
    const landingPos = squareToWorld(landingSq);
    const origRotY = attackerMesh.rotation.y;

    const info = CAPTURE_TITLES[attackerType] || CAPTURE_TITLES.p;
    if (this.onBanner) {
      this.onBanner(info.name, `${attackerType.toUpperCase()} CAPTURE`, info.color);
    }

    // Swing camera to an exciting action angle overlooking the clash
    const midpoint = startPos.clone().lerp(victimPos, 0.65);
    this.board.beginCinematicFocus(midpoint, startPos, this.cinematicCamera);

    try {
      switch (attackerType) {
        case 'p':
          await this._capturePawn(attackerMesh, victimMesh, victimColor, startPos, victimPos, landingPos, origRotY);
          break;
        case 'n':
          await this._captureKnight(attackerMesh, victimMesh, victimColor, startPos, victimPos, landingPos, origRotY);
          break;
        case 'b':
          await this._captureBishop(attackerMesh, victimMesh, victimColor, startPos, victimPos, landingPos, origRotY);
          break;
        case 'r':
          await this._captureRook(attackerMesh, victimMesh, victimColor, startPos, victimPos, landingPos, origRotY);
          break;
        case 'q':
          await this._captureQueen(attackerMesh, victimMesh, victimColor, startPos, victimPos, landingPos, origRotY);
          break;
        case 'k':
          await this._captureKing(attackerMesh, victimMesh, victimColor, startPos, victimPos, landingPos, origRotY);
          break;
        default:
          await this._capturePawn(attackerMesh, victimMesh, victimColor, startPos, victimPos, landingPos, origRotY);
      }
    } finally {
      // Ensure attacker rests cleanly on landing square with original orientation
      attackerMesh.position.copy(landingPos);
      attackerMesh.rotation.set(0, origRotY, 0);
      attackerMesh.scale.set(1, 1, 1);
      // Ensure victim is removed from scene
      if (victimMesh && victimMesh.parent) {
        victimMesh.parent.remove(victimMesh);
      }
      this.board.endCinematicFocus(this.cinematicCamera);
    }
  }

  /**
   * 1. PAWN — Vanguard Shield-Bash & Spear Lunge
   * Braces behind a glowing energy buckler + radiant lance, dashes forward,
   * uppercut-launches the enemy tumbling off the board in slow-motion spin!
   */
  async _capturePawn(attacker, victim, victimColor, startPos, victimPos, landingPos, origRotY) {
    const dir = new THREE.Vector3().subVectors(victimPos, startPos);
    const yaw = Math.atan2(dir.x, dir.z);
    const flatDir = dir.clone().setY(0).normalize();

    // Build glowing energy shield & spear attached to pawn
    const gear = new THREE.Group();
    const shieldGeo = new THREE.CylinderGeometry(0.36, 0.36, 0.06, 6);
    const shieldMat = new THREE.MeshBasicMaterial({
      color: '#3ce0ff',
      transparent: true,
      opacity: 0.78,
      blending: THREE.AdditiveBlending,
    });
    const shield = new THREE.Mesh(shieldGeo, shieldMat);
    shield.rotation.x = Math.PI / 2;
    shield.position.set(-0.22, 0.52, 0.28);
    gear.add(shield);

    const spearGeo = new THREE.ConeGeometry(0.08, 1.35, 8);
    const spearMat = new THREE.MeshBasicMaterial({
      color: '#a8f4ff',
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
    });
    const spear = new THREE.Mesh(spearGeo, spearMat);
    spear.rotation.x = Math.PI / 2;
    spear.position.set(0.22, 0.56, 0.55);
    gear.add(spear);

    const glow = new THREE.PointLight('#47e1ff', 8, 5);
    glow.position.set(0, 0.7, 0.4);
    gear.add(glow);

    gear.scale.setScalar(0.01);
    attacker.add(gear);

    soundEngine.playPawnCapture('windup');
    let impacted = false;
    const launchVel = flatDir.clone().multiplyScalar(6.5).add(new THREE.Vector3(0, 7.6, 0));
    const vPos = victim.position.clone();

    await this._runTask((elapsed, dt) => {
      // Phase 1: Brace & manifest energy shield + spear (0..0.42s)
      if (elapsed < 0.42) {
        const t = easeOutCubic(elapsed / 0.42);
        attacker.rotation.y = yaw;
        attacker.rotation.x = -0.26 * t;
        gear.scale.setScalar(0.01 + t * 0.99);
        attacker.position.copy(startPos).addScaledVector(flatDir, -0.24 * t);
        return false;
      }

      // Phase 2: Explosive spear lunge (0.42..0.70s)
      if (elapsed < 0.70) {
        const t = easeInCubic((elapsed - 0.42) / 0.28);
        const targetLunge = startPos.clone().lerp(victimPos, 0.88);
        attacker.position.lerpVectors(startPos.clone().addScaledVector(flatDir, -0.24), targetLunge, t);
        attacker.position.y = BOARD_Y + Math.sin(t * Math.PI) * 0.25;
        attacker.rotation.x = -0.26 + t * 0.62;
        spear.position.z = 0.55 + t * 0.45;
        return false;
      }

      // Trigger impact once
      if (!impacted) {
        impacted = true;
        soundEngine.playPawnCapture('impact');
        this.board.addScreenShake(0.32);
        this._spawnFlashLight(victimPos, '#47e8ff', 28, 0.42);
        this._spawnShockwaveRing(victimPos, '#5ceeff', 2.0, 0.48, 0.35);
        this._spawnSparks(victimPos.clone().add(new THREE.Vector3(0, 0.55, 0)), 36, '#7bf3ff', {
          speedMin: 2.5,
          speedMax: 7.2,
          upBias: 3.5,
          size: 0.08,
        });
        this._spawnDebris(victimPos, victimColor, 8, flatDir, { speed: 3.2, upSpeed: 4.5, accentGlow: '#3adfff' });
      }

      // Phase 3: Victim uppercut tumble off the board + Pawn steps cleanly to landing square (0.70..1.52s)
      const t3 = clamp01((elapsed - 0.70) / 0.82);
      // Physics flight for launched victim
      launchVel.y -= 15.0 * dt;
      vPos.addScaledVector(launchVel, dt);
      victim.position.copy(vPos);
      victim.rotation.x += 11.5 * dt;
      victim.rotation.z += 7.5 * dt;
      const vScale = Math.max(0.01, 1 - Math.max(0, (t3 - 0.45) / 0.55));
      victim.scale.setScalar(vScale);

      // Attacker settles onto final landing square and dismisses energy gear
      const settleT = easeOutBack(clamp01(t3 * 1.35));
      const strikePos = startPos.clone().lerp(victimPos, 0.88);
      attacker.position.lerpVectors(strikePos, landingPos, clamp01(t3 * 1.4));
      attacker.position.y = BOARD_Y;
      attacker.rotation.x = 0.36 * (1 - clamp01(settleT));
      gear.scale.setScalar(Math.max(0.001, 1 - t3 * 2.2));

      if (t3 >= 1) {
        attacker.remove(gear);
        this._disposeGroup(gear);
        return true;
      }
      return false;
    });
  }

  /**
   * 2. KNIGHT — Phantom Cavalry Leap & Hoof-Slam Shockwave
   * Rears up with spectral violet fire, launches into a towering corkscrew leap
   * leaving glowing comet trails, then meteor-slams straight down shattering the victim!
   */
  async _captureKnight(attacker, victim, victimColor, startPos, victimPos, landingPos, origRotY) {
    const dir = new THREE.Vector3().subVectors(victimPos, startPos);
    const yaw = Math.atan2(dir.x, dir.z);
    soundEngine.playKnightCapture('windup');

    const auraLight = new THREE.PointLight('#b066ff', 10, 6);
    auraLight.position.set(0, 0.6, 0);
    attacker.add(auraLight);

    let impacted = false;
    let trailTimer = 0;

    await this._runTask((elapsed, dt) => {
      // Phase 1: Rear up dramatically (0..0.38s)
      if (elapsed < 0.38) {
        const t = easeOutCubic(elapsed / 0.38);
        attacker.rotation.y = yaw;
        attacker.rotation.x = -0.58 * t;
        attacker.position.y = BOARD_Y + 0.14 * t;
        trailTimer += dt;
        if (trailTimer > 0.07) {
          trailTimer = 0;
          this._spawnSparks(attacker.position.clone().add(new THREE.Vector3(0, 0.15, 0)), 4, '#c77dff', {
            speedMin: 0.4,
            speedMax: 1.5,
            upBias: 1.8,
            gravity: -2,
            size: 0.06,
            lifeMin: 0.25,
            lifeMax: 0.45,
          });
        }
        return false;
      }

      // Phase 2: Towering corkscrew meteor leap (0.38..0.94s)
      if (elapsed < 0.94) {
        const t = clamp01((elapsed - 0.38) / 0.56);
        const e = easeInOutCubic(t);
        attacker.position.lerpVectors(startPos, landingPos, e);
        // Steep meteor dive at end
        const arc = Math.sin(t * Math.PI) * 3.85;
        attacker.position.y = BOARD_Y + arc;
        attacker.rotation.y = yaw + t * Math.PI * 2;
        attacker.rotation.x = -0.58 + t * 1.15;

        // Spectral comet trail behind Knight
        trailTimer += dt;
        if (trailTimer > 0.032) {
          trailTimer = 0;
          this._spawnSparks(attacker.position.clone().add(new THREE.Vector3(0, 0.3, 0)), 3, '#c880ff', {
            speedMin: 0.2,
            speedMax: 0.9,
            upBias: 0.2,
            gravity: -1.5,
            size: 0.09,
            lifeMin: 0.25,
            lifeMax: 0.48,
            bounce: false,
          });
        }
        return false;
      }

      // Impact: Seismic Meteor Slam!
      if (!impacted) {
        impacted = true;
        soundEngine.playKnightCapture('impact');
        this.board.addScreenShake(0.58);
        this._spawnFlashLight(victimPos, '#c56bff', 38, 0.55);
        this._spawnShockwaveRing(victimPos, '#c875ff', 3.4, 0.62, 0.06);
        this._spawnShockwaveRing(victimPos, '#ffd166', 2.2, 0.42, 0.09);
        this._spawnSparks(victimPos.clone().add(new THREE.Vector3(0, 0.2, 0)), 44, '#d99bff', {
          speedMin: 2.2,
          speedMax: 7.5,
          upBias: 4.0,
          size: 0.09,
        });
        this._spawnDebris(victimPos, victimColor, 22, null, {
          speed: 5.2,
          upSpeed: 6.4,
          accentGlow: '#9d4edd',
          chunkScale: 1.05,
        });
        victim.visible = false;
      }

      // Phase 3: Heavy landing squash & heroic recover (0.94..1.58s)
      const t3 = clamp01((elapsed - 0.94) / 0.64);
      attacker.position.copy(landingPos);
      const squash = Math.sin(clamp01(t3 * 3) * Math.PI);
      attacker.scale.set(1 + squash * 0.16, 1 - squash * 0.2, 1 + squash * 0.16);
      attacker.rotation.x = 0.57 * (1 - easeOutCubic(clamp01(t3 * 1.6)));
      attacker.rotation.y = yaw + (origRotY - yaw) * easeInOutCubic(t3);
      auraLight.intensity = 10 * (1 - t3);

      if (t3 >= 1) {
        attacker.remove(auraLight);
        return true;
      }
      return false;
    });
  }

  /**
   * 3. BISHOP — Celestial Orbital Beam & Radiant Smite
   * Levitates and channels a spinning arcane rune under the victim, calling down
   * a towering pillar of celestial golden-violet light that vaporizes the victim into stardust!
   */
  async _captureBishop(attacker, victim, victimColor, startPos, victimPos, landingPos, origRotY) {
    const channelPos = startPos.clone().lerp(victimPos, 0.45);
    soundEngine.playBishopCapture('windup');

    // Arcane rune ring beneath victim
    const runeGroup = new THREE.Group();
    runeGroup.position.set(victimPos.x, BOARD_Y + 0.05, victimPos.z);

    const outerRing = new THREE.Mesh(
      new THREE.RingGeometry(0.55, 0.68, 36),
      new THREE.MeshBasicMaterial({
        color: '#ffd966',
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    outerRing.rotation.x = -Math.PI / 2;
    runeGroup.add(outerRing);

    // Inner hexagonal glyph star
    const hexRing = new THREE.Mesh(
      new THREE.RingGeometry(0.32, 0.42, 6),
      new THREE.MeshBasicMaterial({
        color: '#c79dff',
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    hexRing.rotation.x = -Math.PI / 2;
    hexRing.position.y = 0.01;
    runeGroup.add(hexRing);
    this.board.fxGroup.add(runeGroup);

    // Towering celestial beam (core + aura cylinder)
    const beamGroup = new THREE.Group();
    beamGroup.position.set(victimPos.x, 7.5, victimPos.z);
    const coreBeam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.24, 15, 20, 1, true),
      new THREE.MeshBasicMaterial({
        color: '#fff9e6',
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const outerBeam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.58, 0.68, 15, 24, 1, true),
      new THREE.MeshBasicMaterial({
        color: '#ffd452',
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const violetHelix = new THREE.Mesh(
      new THREE.CylinderGeometry(0.76, 0.42, 15, 6, 1, true),
      new THREE.MeshBasicMaterial({
        color: '#a86bff',
        wireframe: true,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    beamGroup.add(coreBeam, outerBeam, violetHelix);
    beamGroup.scale.set(0.01, 1, 0.01);
    this.board.fxGroup.add(beamGroup);

    const beamLight = new THREE.PointLight('#ffe28a', 0, 16, 1.4);
    beamLight.position.set(victimPos.x, 2.2, victimPos.z);
    this.board.fxGroup.add(beamLight);

    let fired = false;
    let vaporized = false;

    await this._runTask((elapsed, dt) => {
      // Phase 1: Bishop glides halfway, levitates, charges arcane glyph (0..0.54s)
      if (elapsed < 0.54) {
        const t = easeInOutCubic(elapsed / 0.54);
        attacker.position.lerpVectors(startPos, channelPos, t);
        attacker.position.y = BOARD_Y + t * 0.62;
        attacker.rotation.y = origRotY + t * Math.PI * 1.5;

        outerRing.material.opacity = t * 0.9;
        hexRing.material.opacity = t * 0.85;
        runeGroup.rotation.y += dt * 4.5;
        hexRing.rotation.z -= dt * 6.0;

        // Victim trembles & begins lifting
        victim.position.y = BOARD_Y + t * 0.35;
        victim.position.x = victimPos.x + Math.sin(elapsed * 45) * 0.04 * t;
        return false;
      }

      // Fire celestial orbital pillar!
      if (!fired) {
        fired = true;
        soundEngine.playBishopCapture('impact');
        this.board.addScreenShake(0.36);
        this._spawnShockwaveRing(victimPos, '#ffe484', 3.0, 0.72, 0.07);
        this._spawnShockwaveRing(victimPos, '#b97aff', 2.2, 0.55, 0.12);
      }

      // Phase 2: Blinding orbital smite + stardust ascension (0.54..1.28s)
      if (elapsed < 1.28) {
        const t = clamp01((elapsed - 0.54) / 0.74);
        const pulse = Math.sin(t * Math.PI);
        beamGroup.scale.set(0.25 + pulse * 1.15, 1, 0.25 + pulse * 1.15);
        beamGroup.rotation.y += dt * 9.0;
        coreBeam.material.opacity = pulse * 0.95;
        outerBeam.material.opacity = pulse * 0.58;
        violetHelix.material.opacity = pulse * 0.55;
        beamLight.intensity = pulse * 48;

        runeGroup.rotation.y += dt * 8.5;
        attacker.position.y = BOARD_Y + 0.62 + Math.sin(elapsed * 8) * 0.05;

        // Victim ascends, spins rapidly, stretches into beam, then disintegrates into rising stardust!
        if (!vaporized) {
          victim.position.y = BOARD_Y + 0.35 + t * 2.2;
          victim.rotation.y += dt * 16;
          const stretch = 1 + t * 1.8;
          const thin = Math.max(0.05, 1 - t * 1.35);
          victim.scale.set(thin, stretch, thin);

          if (t > 0.58) {
            vaporized = true;
            victim.visible = false;
            this._spawnSparks(victim.position.clone(), 55, '#ffe885', {
              speedMin: 0.4,
              speedMax: 2.6,
              upBias: 3.8,
              gravity: 1.8,
              size: 0.085,
              lifeMin: 0.65,
              lifeMax: 1.2,
              bounce: false,
              swirl: 5.5,
            });
            this._spawnSparks(victim.position.clone(), 25, '#c78cff', {
              speedMin: 0.6,
              speedMax: 2.2,
              upBias: 3.0,
              gravity: 1.4,
              size: 0.07,
              lifeMin: 0.6,
              lifeMax: 1.05,
              bounce: false,
              swirl: -4.5,
            });
          }
        }
        return false;
      }

      // Phase 3: Beam fades & Bishop glides serenely onto conquered square (1.28..1.80s)
      const t3 = clamp01((elapsed - 1.28) / 0.52);
      const e3 = easeInOutCubic(t3);
      beamGroup.visible = false;
      beamLight.intensity = 0;
      outerRing.material.opacity = (1 - t3) * 0.6;
      hexRing.material.opacity = (1 - t3) * 0.5;
      attacker.position.lerpVectors(channelPos, landingPos, e3);
      attacker.position.y = BOARD_Y + (1 - e3) * 0.62;
      attacker.rotation.y = origRotY;

      if (t3 >= 1) {
        this.board.fxGroup.remove(runeGroup);
        this.board.fxGroup.remove(beamGroup);
        this.board.fxGroup.remove(beamLight);
        this._disposeGroup(runeGroup);
        this._disposeGroup(beamGroup);
        return true;
      }
      return false;
    });
  }

  /**
   * 4. ROOK — Siege Battering Ram & Catapult Demolish
   * Anchors down with rumbling tremors, ignites an armored molten energy ram prow,
   * charges full-speed like a juggernaut, and explodes the victim into 28 bouncing stone chunks!
   */
  async _captureRook(attacker, victim, victimColor, startPos, victimPos, landingPos, origRotY) {
    const dir = new THREE.Vector3().subVectors(victimPos, startPos);
    const yaw = Math.atan2(dir.x, dir.z);
    const flatDir = dir.clone().setY(0).normalize();

    soundEngine.playRookCapture('windup');

    // Armored molten siege prow attached to front of Rook
    const ramGroup = new THREE.Group();
    const prowGeo = new THREE.ConeGeometry(0.46, 0.72, 4);
    const prowMat = new THREE.MeshBasicMaterial({
      color: '#ff6a26',
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
    });
    const prow = new THREE.Mesh(prowGeo, prowMat);
    prow.rotation.x = Math.PI / 2;
    prow.rotation.y = Math.PI / 4;
    prow.position.set(0, 0.56, 0.44);
    ramGroup.add(prow);

    const ramRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.42, 0.045, 8, 24),
      new THREE.MeshBasicMaterial({ color: '#ffae42', transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending })
    );
    ramRing.rotation.x = Math.PI / 2;
    ramRing.position.set(0, 0.16, 0);
    ramGroup.add(ramRing);

    const ramLight = new THREE.PointLight('#ff6e24', 12, 7);
    ramLight.position.set(0, 0.6, 0.4);
    ramGroup.add(ramLight);
    ramGroup.scale.setScalar(0.01);
    attacker.add(ramGroup);

    let impacted = false;
    let sparkAcc = 0;

    await this._runTask((elapsed, dt) => {
      // Phase 1: Hunker down & rev siege engine with tremors (0..0.46s)
      if (elapsed < 0.46) {
        const t = clamp01(elapsed / 0.46);
        attacker.rotation.y = yaw;
        ramGroup.scale.setScalar(0.01 + easeOutCubic(t) * 0.99);
        attacker.scale.set(1 + t * 0.12, 1 - t * 0.14, 1 + t * 0.12);
        // Rumbling tremble
        attacker.position.copy(startPos).add(
          new THREE.Vector3((Math.random() - 0.5) * 0.06 * t, 0, (Math.random() - 0.5) * 0.06 * t)
        );
        if (t > 0.3) this.board.addScreenShake(0.045);
        return false;
      }

      // Phase 2: Explosive unstoppable juggernaut charge (0.46..0.82s)
      if (elapsed < 0.82) {
        const t = easeInCubic((elapsed - 0.46) / 0.36);
        attacker.position.lerpVectors(startPos, victimPos, t);
        attacker.scale.set(1.1, 0.88, 1.15);
        attacker.rotation.x = 0.12 * t;

        // Fiery skid sparks behind the charging tower
        sparkAcc += dt;
        if (sparkAcc > 0.025) {
          sparkAcc = 0;
          this._spawnSparks(attacker.position.clone().add(new THREE.Vector3(0, 0.1, 0)), 4, '#ff9436', {
            speedMin: 1.0,
            speedMax: 3.2,
            upBias: 1.6,
            size: 0.075,
            lifeMin: 0.25,
            lifeMax: 0.5,
          });
        }
        return false;
      }

      // Colossal demolition impact!
      if (!impacted) {
        impacted = true;
        soundEngine.playRookCapture('impact');
        this.board.addScreenShake(0.72);
        this._spawnFlashLight(victimPos, '#ff7b29', 46, 0.6);
        this._spawnShockwaveRing(victimPos, '#ff6a1a', 3.6, 0.65, 0.06);
        this._spawnShockwaveRing(victimPos, '#ffd06b', 2.4, 0.44, 0.10);
        this._spawnSparks(victimPos.clone().add(new THREE.Vector3(0, 0.45, 0)), 48, '#ffae42', {
          speedMin: 3.0,
          speedMax: 8.5,
          upBias: 4.5,
          size: 0.1,
        });
        this._spawnDebris(victimPos, victimColor, 28, flatDir, {
          speed: 5.5,
          upSpeed: 6.2,
          accentGlow: '#ff5511',
          chunkScale: 1.15,
        });
        victim.visible = false;
      }

      // Phase 3: Heavy overshoot recoil & solid lock-in (0.82..1.62s)
      const t3 = clamp01((elapsed - 0.82) / 0.80);
      const recoil = Math.sin(clamp01(t3 * 2.2) * Math.PI) * 0.26;
      attacker.position.copy(landingPos).addScaledVector(flatDir, recoil);
      attacker.rotation.x = 0.12 * (1 - t3);
      attacker.scale.set(
        1 + 0.1 * (1 - t3),
        0.88 + 0.12 * easeOutBack(clamp01(t3 * 1.4)),
        1 + 0.15 * (1 - t3)
      );
      ramGroup.scale.setScalar(Math.max(0.001, 1 - t3 * 2.4));

      if (t3 >= 1) {
        attacker.remove(ramGroup);
        this._disposeGroup(ramGroup);
        return true;
      }
      return false;
    });
  }

  /**
   * 5. QUEEN — Royal Blade Vortex & Arcane Execution
   * Glides into combat range, ascends while summoning 6 orbiting crystalline energy blades,
   * unleashes a triple-angle luminous crescent slash cyclone, and detonates a crimson-gold supernova!
   */
  async _captureQueen(attacker, victim, victimColor, startPos, victimPos, landingPos, origRotY) {
    const hoverPos = startPos.clone().lerp(victimPos, 0.56);
    soundEngine.playQueenCapture('windup');

    // Summon 6 crystalline royal energy blades
    const bladesGroup = new THREE.Group();
    const blades = [];
    const bladeGeo = new THREE.OctahedronGeometry(0.14, 0);
    bladeGeo.scale(0.55, 2.6, 0.28);

    for (let i = 0; i < 6; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? '#ff4d94' : '#ffd86b',
        transparent: true,
        opacity: 0.92,
        blending: THREE.AdditiveBlending,
      });
      const b = new THREE.Mesh(bladeGeo, mat);
      bladesGroup.add(b);
      blades.push(b);
    }
    this.board.fxGroup.add(bladesGroup);

    const queenLight = new THREE.PointLight('#ff4d94', 18, 9);
    queenLight.position.copy(hoverPos).add(new THREE.Vector3(0, 1.4, 0));
    this.board.fxGroup.add(queenLight);

    let slash1 = false;
    let slash2 = false;
    let slash3 = false;
    let detonated = false;

    await this._runTask((elapsed, dt) => {
      // Phase 1: Glide & ascend while blades bloom in halo around Queen (0..0.52s)
      if (elapsed < 0.52) {
        const t = easeInOutCubic(elapsed / 0.52);
        attacker.position.lerpVectors(startPos, hoverPos, t);
        attacker.position.y = BOARD_Y + t * 0.72;
        attacker.rotation.y = origRotY + t * Math.PI * 2;

        bladesGroup.position.copy(attacker.position).add(new THREE.Vector3(0, 0.9, 0));
        const rad = 0.25 + t * 0.85;
        blades.forEach((b, i) => {
          const a = (i / 6) * Math.PI * 2 + elapsed * 7.5;
          b.position.set(Math.cos(a) * rad, Math.sin(a * 2) * 0.12, Math.sin(a) * rad);
          b.rotation.set(0.35, -a, Math.PI / 2);
          b.scale.setScalar(0.1 + t * 0.95);
        });
        queenLight.position.copy(bladesGroup.position);
        return false;
      }

      // Phase 2: Blades swirl around Victim with 3 razor crescent slashes (0.52..1.24s)
      if (elapsed < 1.24) {
        const t = clamp01((elapsed - 0.52) / 0.72);
        const orbitCenter = victimPos.clone().add(new THREE.Vector3(0, 0.78, 0));
        bladesGroup.position.lerpVectors(
          hoverPos.clone().add(new THREE.Vector3(0, 1.6, 0)),
          orbitCenter,
          easeOutCubic(clamp01(t * 2.2))
        );

        const tighten = 1.25 - t * 0.85;
        blades.forEach((b, i) => {
          const a = (i / 6) * Math.PI * 2 + elapsed * (11 + t * 14);
          b.position.set(Math.cos(a) * tighten, Math.sin(a * 3 + i) * 0.28, Math.sin(a) * tighten);
          b.rotation.set(Math.PI / 3, -a, Math.PI / 2);
        });
        queenLight.position.copy(orbitCenter);

        // Victim levitates & shudders under slashes
        victim.position.y = BOARD_Y + t * 0.45;
        victim.position.x = victimPos.x + Math.sin(elapsed * 58) * 0.05;

        if (!slash1 && t > 0.18) {
          slash1 = true;
          this._spawnSlashArc(victimPos, '#ff4d94', 0.45, 0.4, 0.6, 0.36);
          this._spawnSparks(orbitCenter, 16, '#ff7eb6', { speedMin: 2, speedMax: 5, upBias: 1.5, size: 0.07 });
          this.board.addScreenShake(0.16);
        }
        if (!slash2 && t > 0.48) {
          slash2 = true;
          this._spawnSlashArc(victimPos, '#ffd86b', -0.55, -0.5, -0.8, 0.36);
          this._spawnSparks(orbitCenter, 16, '#ffe082', { speedMin: 2, speedMax: 5, upBias: 1.5, size: 0.07 });
          this.board.addScreenShake(0.18);
        }
        if (!slash3 && t > 0.76) {
          slash3 = true;
          this._spawnSlashArc(victimPos, '#ff3377', Math.PI / 2, 0.1, 0.2, 0.38);
          this.board.addScreenShake(0.22);
        }
        return false;
      }

      // Phase 3: Royal Supernova Detonation + Queen descends onto throne square! (1.24..1.92s)
      if (!detonated) {
        detonated = true;
        soundEngine.playQueenCapture('impact');
        this.board.addScreenShake(0.55);
        this._spawnFlashLight(victimPos, '#ff4d94', 44, 0.62);
        this._spawnShockwaveRing(victimPos, '#ff4d94', 3.5, 0.65, 0.28);
        this._spawnShockwaveRing(victimPos, '#ffe078', 2.4, 0.48, 0.1);
        this._spawnSparks(victimPos.clone().add(new THREE.Vector3(0, 0.7, 0)), 52, '#ff66a6', {
          speedMin: 2.5,
          speedMax: 7.8,
          upBias: 3.2,
          size: 0.09,
          swirl: 3.2,
        });
        this._spawnDebris(victimPos, victimColor, 20, null, {
          speed: 4.8,
          upSpeed: 6.0,
          accentGlow: '#ff3884',
          chunkScale: 0.95,
        });
        victim.visible = false;
        bladesGroup.visible = false;
      }

      const t3 = clamp01((elapsed - 1.24) / 0.68);
      const e3 = easeInOutCubic(t3);
      attacker.position.lerpVectors(hoverPos, landingPos, e3);
      attacker.position.y = BOARD_Y + (1 - e3) * 0.72;
      attacker.rotation.y = origRotY;
      queenLight.intensity = 18 * (1 - t3);

      if (t3 >= 1) {
        this.board.fxGroup.remove(bladesGroup);
        this.board.fxGroup.remove(queenLight);
        this._disposeGroup(bladesGroup);
        return true;
      }
      return false;
    });
  }

  /**
   * 6. KING — Sovereign Gravity Decree & Royal Thunderstrike
   * Marches forward with golden sovereign aura, summons jagged branching lightning
   * bolts straight from the heavens to electrify & shatter the victim, then plants down with a gong!
   */
  async _captureKing(attacker, victim, victimColor, startPos, victimPos, landingPos, origRotY) {
    const dir = new THREE.Vector3().subVectors(victimPos, startPos);
    const flatDir = dir.clone().setY(0).normalize();
    const decreePos = startPos.clone().addScaledVector(flatDir, 0.35);

    soundEngine.playKingCapture('windup');

    // Golden sovereign crown halo around the King
    const halo = new THREE.Mesh(
      new THREE.TorusGeometry(0.65, 0.04, 10, 36),
      new THREE.MeshBasicMaterial({
        color: '#ffd866',
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
      })
    );
    halo.rotation.x = Math.PI / 2;
    halo.position.y = 0.25;
    attacker.add(halo);

    // Static charge cage around victim
    const staticRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.55, 0.03, 8, 28),
      new THREE.MeshBasicMaterial({
        color: '#63d8ff',
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
      })
    );
    staticRing.position.set(victimPos.x, 0.6, victimPos.z);
    this.board.fxGroup.add(staticRing);

    let activeBolt = null;
    let boltTimer = 0;
    let struck = false;
    let shattered = false;

    const clearBolt = () => {
      if (activeBolt) {
        this.board.fxGroup.remove(activeBolt);
        this._disposeGroup(activeBolt);
        activeBolt = null;
      }
    };

    await this._runTask((elapsed, dt) => {
      // Phase 1: Sovereign rise & gathering storm (0..0.52s)
      if (elapsed < 0.52) {
        const t = easeInOutCubic(elapsed / 0.52);
        attacker.position.lerpVectors(startPos, decreePos, t);
        attacker.position.y = BOARD_Y + t * 0.55;
        halo.material.opacity = t * 0.92;
        halo.scale.setScalar(0.6 + t * 0.75);
        halo.position.y = 0.25 + t * 1.1;

        staticRing.material.opacity = t * 0.85;
        staticRing.rotation.x += dt * 9;
        staticRing.rotation.y += dt * 7;
        victim.position.x = victimPos.x + Math.sin(elapsed * 60) * 0.035 * t;
        return false;
      }

      // Phase 2: Jagged Lightning Strikes! (0.52..1.18s)
      if (elapsed < 1.18) {
        const t = clamp01((elapsed - 0.52) / 0.66);
        if (!struck) {
          struck = true;
          soundEngine.playKingCapture('impact');
          this.board.addScreenShake(0.65);
          this._spawnShockwaveRing(victimPos, '#63d8ff', 3.4, 0.62, 0.07);
          this._spawnShockwaveRing(victimPos, '#ffd866', 2.4, 0.48, 0.11);
        }

        // Regenerate jagged branching lightning bolt every 0.09s for crackling strobe effect
        boltTimer -= dt;
        if (boltTimer <= 0 && t < 0.78) {
          boltTimer = 0.095;
          clearBolt();
          const skyStart = new THREE.Vector3(
            victimPos.x + (Math.random() - 0.5) * 1.4,
            14.5,
            victimPos.z + (Math.random() - 0.5) * 1.4
          );
          activeBolt = this._createLightningBolt(
            skyStart,
            victimPos.clone().add(new THREE.Vector3(0, 0.5, 0)),
            t < 0.4 ? '#7ce8ff' : '#ffe37a',
            3
          );
          this.board.fxGroup.add(activeBolt);
          this._spawnFlashLight(victimPos, '#7be8ff', 50, 0.14);
        }

        staticRing.rotation.x += dt * 16;
        staticRing.rotation.z += dt * 14;
        victim.position.x = victimPos.x + (Math.random() - 0.5) * 0.16;
        victim.position.z = victimPos.z + (Math.random() - 0.5) * 0.16;

        if (!shattered && t > 0.52) {
          shattered = true;
          clearBolt();
          victim.visible = false;
          staticRing.visible = false;
          this.board.addScreenShake(0.45);
          this._spawnSparks(victimPos.clone().add(new THREE.Vector3(0, 0.6, 0)), 48, '#7ce8ff', {
            speedMin: 2.5,
            speedMax: 7.5,
            upBias: 3.8,
            size: 0.09,
          });
          this._spawnSparks(victimPos.clone().add(new THREE.Vector3(0, 0.6, 0)), 24, '#ffd966', {
            speedMin: 2.0,
            speedMax: 5.5,
            upBias: 3.0,
            size: 0.08,
          });
          this._spawnDebris(victimPos, victimColor, 26, null, {
            speed: 5.0,
            upSpeed: 6.2,
            accentGlow: '#4dc9ff',
            chunkScale: 1.0,
          });
        }
        return false;
      }

      // Phase 3: King marches onto conquered square & plants with golden stomp (1.18..1.80s)
      clearBolt();
      const t3 = clamp01((elapsed - 1.18) / 0.62);
      const e3 = easeInOutCubic(t3);
      attacker.position.lerpVectors(decreePos, landingPos, e3);
      attacker.position.y = BOARD_Y + Math.max(0, (1 - t3 * 1.4)) * 0.55;
      halo.material.opacity = (1 - t3) * 0.9;
      halo.scale.setScalar(1.35 - t3 * 0.6);

      if (t3 >= 1) {
        attacker.remove(halo);
        halo.geometry.dispose();
        halo.material.dispose();
        this.board.fxGroup.remove(staticRing);
        staticRing.geometry.dispose();
        staticRing.material.dispose();
        this._spawnShockwaveRing(landingPos, '#ffd866', 1.8, 0.45, 0.05);
        return true;
      }
      return false;
    });
  }
}
