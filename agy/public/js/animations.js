/**
 * Medieval 3D Combat & Capture Animation System
 * Features:
 *  - 6 unique medieval weapon capture animations (one per attacking piece)
 *  - 8 bespoke piece-vs-piece medieval duel animations (e.g., Bishop takes Knight,
 *    Knight vs Knight Joust, Queen vs Queen Swordfight, Pawn Crossbow Ambush, etc.)
 *  - Smooth quiet moves, knight hops, castling, and royal pawn promotion.
 */

import * as THREE from 'three';
import { squareToWorld, BOARD_Y } from './board3d.js';
import { soundEngine } from './audio.js';
import {
  createSword,
  createSabre,
  createShield,
  createHalberd,
  createJoustingLance,
  createWarMace,
  createCrozierHook,
  createSiegeCatapult,
  createSiegeBoulder,
  createCrossbow,
  createCrossbowBolt,
  createPortcullis,
  createFireFlask,
} from './weapons.js';

const clamp01 = (v) => Math.max(0, Math.min(1, v));
const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);
const easeInCubic = (t) => t * t * t;
const easeInOutCubic = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const easeOutBack = (t) => {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
};

const PIECE_NAMES = {
  p: 'PAWN',
  n: 'KNIGHT',
  b: 'BISHOP',
  r: 'ROOK',
  q: 'QUEEN',
  k: 'KING',
};

export const CAPTURE_TITLES = {
  p: { name: 'Pike & Shield Wall', color: '#d8b464' },
  n: { name: 'Tournament Lance Charge', color: '#d99345' },
  b: { name: "Inquisitor's Mace Smash", color: '#e5c158' },
  r: { name: 'Siege Catapult Barrage', color: '#df6c3a' },
  q: { name: 'Royal Greatsword Flourish', color: '#e05568' },
  k: { name: 'Sovereign Claymore Cleave', color: '#f0cc6e' },
};

export const MATCHUP_TITLES = {
  b_x_n: { name: 'Crozier Hook & Unhorse', color: '#e8c460' },
  n_x_n: { name: 'Grand Tournament Joust', color: '#e09a48' },
  q_x_q: { name: 'Duel of the Crowns', color: '#e85a6f' },
  p_x_q: { name: 'Crossbow Regicide', color: '#d4ad58' },
  r_x_n: { name: 'Iron Portcullis Trap', color: '#d87242' },
  n_x_q: { name: 'Cavalry Sabre Vault', color: '#d88c4a' },
  k_x_q: { name: 'Shield-Wall Execution', color: '#f0ce74' },
  b_x_r: { name: 'Greek Fire Breach', color: '#f07c38' },
};

export class AnimationController {
  constructor(board3d) {
    this.board = board3d;
    this.activeTasks = [];
    this.particles = [];
    this.debris = [];
    this.flyingParts = []; // detached real 3D heads / riders / toppling bodies
    this.tempFx = [];
    this.speedMultiplier = 1.0;
    this.cinematicCamera = true;
    this.onBanner = null; // optional callback(title, subtitle, accentColor)

    this.board.onUpdate((dt) => this._tick(dt));
  }

  _tick(dt) {
    const scaledDt = dt * this.speedMultiplier;

    for (let i = this.activeTasks.length - 1; i >= 0; i--) {
      const task = this.activeTasks[i];
      task.elapsed += scaledDt;
      const done = task.update(task.elapsed, scaledDt);
      if (done) {
        this.activeTasks.splice(i, 1);
        task.resolve();
      }
    }

    // Update sparks, embers & dust puffs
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
      if (p.drag) {
        p.vel.multiplyScalar(1 - p.drag * dt);
      }
      p.mesh.position.addScaledVector(p.vel, dt);
      if (p.bounce && p.mesh.position.y < 0.04) {
        p.mesh.position.y = 0.04;
        p.vel.y = Math.abs(p.vel.y) * 0.42;
        p.vel.x *= 0.78;
        p.vel.z *= 0.78;
      }
      const scale = p.grow
        ? p.startScale * (1 + ratio * 1.6)
        : Math.max(0.001, p.startScale * (1 - ratio * 0.85));
      p.mesh.scale.setScalar(scale);
      p.mesh.material.opacity = (1 - ratio) * p.startOpacity;
    }

    // Update 3D physics debris (shattered marble/stone/wood fragments)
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
      d.vel.y -= 17.0 * dt;
      d.mesh.position.addScaledVector(d.vel, dt);
      d.mesh.rotation.x += d.angVel.x * dt;
      d.mesh.rotation.y += d.angVel.y * dt;
      d.mesh.rotation.z += d.angVel.z * dt;
      if (d.mesh.position.y < d.halfSize) {
        d.mesh.position.y = d.halfSize;
        d.vel.y = Math.abs(d.vel.y) * 0.4;
        d.vel.x *= 0.74;
        d.vel.z *= 0.74;
        d.angVel.multiplyScalar(0.78);
      }
      const fadeStart = d.life * 0.65;
      if (d.age > fadeStart) {
        const f = 1 - (d.age - fadeStart) / (d.life - fadeStart);
        d.mesh.material.opacity = Math.max(0, f);
        d.mesh.scale.setScalar(Math.max(0.01, f));
      }
    }

    // Update detached real 3D piece parts (severed horse head, unhorsed rider, etc.)
    for (let i = this.flyingParts.length - 1; i >= 0; i--) {
      const f = this.flyingParts[i];
      f.age += dt;
      if (f.age >= f.life) {
        this.board.fxGroup.remove(f.obj);
        this.flyingParts.splice(i, 1);
        continue;
      }
      f.vel.y -= 16.5 * dt;
      f.obj.position.addScaledVector(f.vel, dt);
      f.obj.rotation.x += f.angVel.x * dt;
      f.obj.rotation.y += f.angVel.y * dt;
      f.obj.rotation.z += f.angVel.z * dt;
      if (f.obj.position.y < f.floorY) {
        f.obj.position.y = f.floorY;
        f.vel.y = Math.abs(f.vel.y) * 0.44;
        f.vel.x *= 0.72;
        f.vel.z *= 0.72;
        f.angVel.multiplyScalar(0.74);
      }
      const fadeStart = f.life * 0.72;
      if (f.age > fadeStart) {
        const ratio = 1 - (f.age - fadeStart) / (f.life - fadeStart);
        f.obj.scale.setScalar(Math.max(0.01, ratio));
      }
    }

    // Update temporary slash arcs, shockwave dust rings & flashes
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

  // --- MEDIEVAL VFX SPAWNERS ---

  _spawnSparks(origin, count, colorHex = '#ffcb6b', opts = {}) {
    const {
      speedMin = 2.2,
      speedMax = 6.8,
      upBias = 2.4,
      gravity = -11.5,
      size = 0.06,
      lifeMin = 0.3,
      lifeMax = 0.7,
      bounce = true,
    } = opts;

    for (let i = 0; i < count; i++) {
      const geo = new THREE.OctahedronGeometry(size * (0.6 + Math.random() * 0.7), 0);
      const mat = new THREE.MeshBasicMaterial({
        color: i % 3 === 0 ? '#fff2cc' : colorHex,
        transparent: true,
        opacity: 1,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.copy(origin).add(
        new THREE.Vector3((Math.random() - 0.5) * 0.25, Math.random() * 0.25, (Math.random() - 0.5) * 0.25)
      );
      this.board.fxGroup.add(mesh);

      const theta = Math.random() * Math.PI * 2;
      const spd = speedMin + Math.random() * (speedMax - speedMin);
      const vel = new THREE.Vector3(
        Math.cos(theta) * spd,
        upBias + Math.random() * (speedMax * 0.65),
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
      });
    }
  }

  /** Soft medieval stone dust / smoke cloud burst */
  _spawnDust(origin, count = 14, colorHex = '#b8afa0') {
    for (let i = 0; i < count; i++) {
      const r = 0.09 + Math.random() * 0.1;
      const geo = new THREE.DodecahedronGeometry(r, 0);
      const mat = new THREE.MeshStandardMaterial({
        color: colorHex,
        roughness: 0.95,
        metalness: 0,
        transparent: true,
        opacity: 0.52,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(
        origin.x + (Math.random() - 0.5) * 0.45,
        Math.max(0.08, origin.y + Math.random() * 0.22),
        origin.z + (Math.random() - 0.5) * 0.45
      );
      this.board.fxGroup.add(mesh);

      const theta = Math.random() * Math.PI * 2;
      const spd = 0.9 + Math.random() * 2.2;
      this.particles.push({
        mesh,
        vel: new THREE.Vector3(Math.cos(theta) * spd, 0.7 + Math.random() * 1.4, Math.sin(theta) * spd),
        gravity: -0.6,
        drag: 2.0,
        age: 0,
        life: 0.48 + Math.random() * 0.35,
        startScale: 1,
        startOpacity: 0.52,
        bounce: false,
        grow: true,
      });
    }
  }

  /** Flying oak wood splinters (for jousting lances & shields) */
  _spawnWoodSplinters(origin, count = 14, impulseDir = null) {
    for (let i = 0; i < count; i++) {
      const sx = 0.03 + Math.random() * 0.03;
      const sy = 0.16 + Math.random() * 0.22;
      const sz = 0.03 + Math.random() * 0.03;
      const geo = new THREE.BoxGeometry(sx, sy, sz);
      const mat = new THREE.MeshStandardMaterial({
        color: i % 3 === 0 ? '#7a5230' : '#4f321c',
        roughness: 0.85,
        metalness: 0.05,
        transparent: true,
        opacity: 1,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.copy(origin).add(
        new THREE.Vector3((Math.random() - 0.5) * 0.3, Math.random() * 0.4, (Math.random() - 0.5) * 0.3)
      );
      this.board.fxGroup.add(mesh);

      const theta = Math.random() * Math.PI * 2;
      const spd = 2.5 + Math.random() * 4.5;
      const vel = new THREE.Vector3(Math.cos(theta) * spd, 3.0 + Math.random() * 3.8, Math.sin(theta) * spd);
      if (impulseDir) vel.addScaledVector(impulseDir, 3.2);

      this.debris.push({
        mesh,
        vel,
        angVel: new THREE.Vector3((Math.random() - 0.5) * 18, (Math.random() - 0.5) * 18, (Math.random() - 0.5) * 18),
        halfSize: 0.04,
        age: 0,
        life: 0.85 + Math.random() * 0.45,
      });
    }
  }

  _spawnDebris(origin, victimColor, count, impulseDir = null, opts = {}) {
    const { speed = 4.6, upSpeed = 5.2, chunkScale = 1.0 } = opts;
    const baseColor = victimColor === 'w' ? '#d4b380' : '#3d2415';
    const trimColor = victimColor === 'w' ? '#c89c48' : '#b57242';

    for (let i = 0; i < count; i++) {
      const isTrim = i % 4 === 0;
      const sx = (0.09 + Math.random() * 0.13) * chunkScale;
      const sy = (0.08 + Math.random() * 0.14) * chunkScale;
      const sz = (0.09 + Math.random() * 0.13) * chunkScale;
      const geo = i % 3 === 0 ? new THREE.DodecahedronGeometry(sx * 0.85, 0) : new THREE.BoxGeometry(sx, sy, sz);
      const mat = new THREE.MeshStandardMaterial({
        color: isTrim ? trimColor : baseColor,
        roughness: isTrim ? 0.25 : 0.35,
        metalness: isTrim ? 0.84 : 0.12,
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

  _spawnShockwaveRing(pos, colorHex = '#e6c88a', maxRadius = 2.1, life = 0.48, yOffset = 0.05) {
    const geo = new THREE.RingGeometry(0.18, 0.3, 40);
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.78,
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
        mat.opacity = (1 - t) * 0.78;
      },
      dispose: () => {
        geo.dispose();
        mat.dispose();
      },
    });
  }

  _spawnFlashLight(pos, colorHex = '#ffbe66', intensity = 24, life = 0.35) {
    const light = new THREE.PointLight(colorHex, intensity, 10, 1.6);
    light.position.copy(pos).add(new THREE.Vector3(0, 1.0, 0));
    this.board.fxGroup.add(light);
    this.tempFx.push({
      obj: light,
      age: 0,
      life,
      update: (t) => {
        light.intensity = intensity * Math.pow(1 - t, 2.0);
      },
      dispose: () => {},
    });
  }

  /** Crisp metallic steel blade trail arc */
  _spawnSteelSlash(center, rotX, rotY, rotZ, colorHex = '#f5e6c8', life = 0.28) {
    const geo = new THREE.RingGeometry(0.55, 0.88, 28, 1, 0, Math.PI * 0.95);
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(center).add(new THREE.Vector3(0, 0.82, 0));
    mesh.rotation.set(rotX, rotY, rotZ);
    this.board.fxGroup.add(mesh);

    this.tempFx.push({
      obj: mesh,
      age: 0,
      life,
      update: (t) => {
        mesh.rotation.z += 0.22;
        const s = 0.7 + easeOutCubic(t) * 0.85;
        mesh.scale.setScalar(s);
        mat.opacity = (1 - t) * 0.85;
      },
      dispose: () => {
        geo.dispose();
        mat.dispose();
      },
    });
  }

  /**
   * Detach a real 3D sub-group from a victim piece (e.g., the Knight's horse head
   * or mounted armored rider) and launch it spinning & bouncing across the wooden board!
   */
  _detachAndLaunchPart(part, launchVel, angVel = null, life = 1.65, floorY = 0.22) {
    if (!part || !part.parent) return false;
    part.updateWorldMatrix(true, false);
    const worldPos = new THREE.Vector3();
    const worldQuat = new THREE.Quaternion();
    const worldScale = new THREE.Vector3();
    part.matrixWorld.decompose(worldPos, worldQuat, worldScale);

    part.parent.remove(part);
    this.board.fxGroup.add(part);
    part.position.copy(worldPos);
    part.quaternion.copy(worldQuat);
    part.scale.copy(worldScale);

    this.flyingParts.push({
      obj: part,
      vel: launchVel.clone(),
      angVel:
        angVel ||
        new THREE.Vector3(
          (Math.random() - 0.5) * 14,
          (Math.random() - 0.5) * 10,
          (Math.random() - 0.5) * 14
        ),
      floorY,
      age: 0,
      life,
    });
    return true;
  }

  /** Helper: slice the victim's real head off and launch it bouncing across the oak board */
  _beheadVictim(victim, flatDir) {
    const head = victim?.userData?.headGroup;
    if (!head || !head.parent) return false;
    const side = new THREE.Vector3(-flatDir.z, 0, flatDir.x);
    const vel = flatDir
      .clone()
      .multiplyScalar(2.6)
      .addScaledVector(side, 2.2 + Math.random() * 1.4)
      .add(new THREE.Vector3(0, 5.2, 0));
    return this._detachAndLaunchPart(head, vel, new THREE.Vector3(11, 6, -9), 1.8, 0.24);
  }

  /** Helper: knock the armored rider off the Knight's warhorse */
  _unhorseRider(victim, flatDir) {
    const rider = victim?.userData?.riderGroup;
    if (!rider || !rider.parent) return false;
    const side = new THREE.Vector3(-flatDir.z, 0, flatDir.x);
    const vel = flatDir
      .clone()
      .multiplyScalar(4.2)
      .addScaledVector(side, -1.8)
      .add(new THREE.Vector3(0, 5.8, 0));
    return this._detachAndLaunchPart(rider, vel, new THREE.Vector3(-10, 8, 9), 1.75, 0.22);
  }

  /** Subtle crimson medieval impact sparks */
  _spawnCrimsonBurst(origin, count = 16) {
    for (let i = 0; i < count; i++) {
      const geo = new THREE.DodecahedronGeometry(0.045 + Math.random() * 0.04, 0);
      const mat = new THREE.MeshStandardMaterial({
        color: i % 2 === 0 ? '#8c1418' : '#b81d24',
        roughness: 0.45,
        metalness: 0.1,
        transparent: true,
        opacity: 0.92,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.copy(origin).add(
        new THREE.Vector3((Math.random() - 0.5) * 0.22, Math.random() * 0.25, (Math.random() - 0.5) * 0.22)
      );
      this.board.fxGroup.add(mesh);

      const theta = Math.random() * Math.PI * 2;
      const spd = 1.6 + Math.random() * 3.8;
      this.particles.push({
        mesh,
        vel: new THREE.Vector3(Math.cos(theta) * spd, 2.0 + Math.random() * 3.2, Math.sin(theta) * spd),
        gravity: -13.5,
        age: 0,
        life: 0.45 + Math.random() * 0.35,
        startScale: 1,
        startOpacity: 0.92,
        bounce: true,
      });
    }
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
    this._spawnShockwaveRing(kTo, '#e8c468', 1.4, 0.45);
  }

  async animatePromotion(sq, newType, color) {
    const pos = squareToWorld(sq);
    soundEngine.playPromote();
    this._spawnFlashLight(pos, '#ffcb66', 24, 0.65);
    this._spawnShockwaveRing(pos, '#e0b354', 2.0, 0.6);
    this._spawnSparks(pos.clone().add(new THREE.Vector3(0, 0.55, 0)), 32, '#ffd478', {
      speedMin: 0.8,
      speedMax: 2.6,
      upBias: 3.2,
      gravity: -4.5,
      size: 0.065,
      bounce: true,
    });

    // Descending gilded medieval coronet ring (replaces sci-fi light beam)
    const crownGeo = new THREE.TorusGeometry(0.46, 0.045, 10, 28);
    const crownMat = new THREE.MeshStandardMaterial({
      color: '#e5be62',
      roughness: 0.28,
      metalness: 0.9,
      transparent: true,
      opacity: 1,
    });
    const crownRing = new THREE.Mesh(crownGeo, crownMat);
    crownRing.rotation.x = Math.PI / 2;
    crownRing.position.set(pos.x, 2.6, pos.z);
    this.board.fxGroup.add(crownRing);

    let swapped = false;
    await this._runTask((elapsed) => {
      const t = clamp01(elapsed / 0.65);
      crownRing.position.y = 2.6 - easeOutCubic(t) * 1.9;
      crownRing.rotation.z += 0.14;
      crownMat.opacity = t < 0.7 ? 1 : (1 - (t - 0.7) / 0.3);
      if (t >= 0.48 && !swapped) {
        swapped = true;
        this.board.spawnPieceAt(newType, color, sq);
        this._spawnDust(pos, 10, '#c7b89c');
      }
      if (t >= 1) {
        this.board.fxGroup.remove(crownRing);
        crownGeo.dispose();
        crownMat.dispose();
        return true;
      }
      return false;
    });
  }

  // =========================================================================
  // DISPATCHER: 8 SPECIAL MATCHUP DUELS + 6 UNIQUE MEDIEVAL PIECE CAPTURES
  // =========================================================================

  async animateCapture({ attackerMesh, attackerType, victimMesh, victimType, victimColor, landingSq, victimSq }) {
    const startPos = attackerMesh.position.clone();
    const victimPos = squareToWorld(victimSq);
    const landingPos = squareToWorld(landingSq);
    const origRotY = attackerMesh.rotation.y;
    const vType = victimType || victimMesh?.userData?.pieceType || 'p';
    const matchupKey = `${attackerType}_x_${vType}`;
    const specialInfo = MATCHUP_TITLES[matchupKey];

    if (this.onBanner) {
      if (specialInfo) {
        this.onBanner(
          specialInfo.name,
          `${PIECE_NAMES[attackerType]} × ${PIECE_NAMES[vType]} · SPECIAL DUEL`,
          specialInfo.color
        );
      } else {
        const info = CAPTURE_TITLES[attackerType] || CAPTURE_TITLES.p;
        this.onBanner(info.name, `${PIECE_NAMES[attackerType]} CAPTURE`, info.color);
      }
    }

    const midpoint = startPos.clone().lerp(victimPos, 0.6);
    this.board.beginCinematicFocus(midpoint, startPos, this.cinematicCamera);

    const ctx = {
      attacker: attackerMesh,
      victim: victimMesh,
      attackerColor: attackerMesh.userData?.color || (victimColor === 'w' ? 'b' : 'w'),
      victimColor,
      startPos,
      victimPos,
      landingPos,
      origRotY,
    };

    try {
      // 1. Check for bespoke piece-vs-piece medieval duel first!
      switch (matchupKey) {
        case 'b_x_n':
          await this._duelBishopTakesKnight(ctx);
          break;
        case 'n_x_n':
          await this._duelKnightJoust(ctx);
          break;
        case 'q_x_q':
          await this._duelQueenSwordfight(ctx);
          break;
        case 'p_x_q':
          await this._duelPawnCrossbowQueen(ctx);
          break;
        case 'r_x_n':
          await this._duelRookPortcullisKnight(ctx);
          break;
        case 'n_x_q':
          await this._duelKnightSabreQueen(ctx);
          break;
        case 'k_x_q':
          await this._duelKingVsQueen(ctx);
          break;
        case 'b_x_r':
          await this._duelBishopFireRook(ctx);
          break;
        default:
          // 2. Otherwise play the attacking piece's signature medieval weapon capture!
          switch (attackerType) {
            case 'p':
              await this._capturePawn(ctx);
              break;
            case 'n':
              await this._captureKnight(ctx);
              break;
            case 'b':
              await this._captureBishop(ctx);
              break;
            case 'r':
              await this._captureRook(ctx);
              break;
            case 'q':
              await this._captureQueen(ctx);
              break;
            case 'k':
              await this._captureKing(ctx);
              break;
            default:
              await this._capturePawn(ctx);
          }
      }
    } finally {
      attackerMesh.position.copy(landingPos);
      attackerMesh.rotation.set(0, origRotY, 0);
      attackerMesh.scale.set(1, 1, 1);
      if (victimMesh && victimMesh.parent) {
        victimMesh.parent.remove(victimMesh);
      }
      this.board.endCinematicFocus(this.cinematicCamera);
    }
  }

  // =========================================================================
  // THE 6 SIGNATURE MEDIEVAL CAPTURE ANIMATIONS
  // =========================================================================

  /**
   * 1. PAWN — Pike & Shield Wall Thrust
   * Raises an iron-rimmed heater shield and levels a steel halberd/pike,
   * shield-bashes the foe with sparks, then thrusts upward launching the victim!
   */
  async _capturePawn({ attacker, victim, attackerColor, victimColor, startPos, victimPos, landingPos, origRotY }) {
    const dir = new THREE.Vector3().subVectors(victimPos, startPos);
    const yaw = Math.atan2(dir.x, dir.z);
    const flatDir = dir.clone().setY(0).normalize();

    const shield = createShield({ accentHex: attackerColor === 'w' ? '#1f4e8c' : '#8f1d28', scale: 0.92 });
    shield.position.set(-0.28, 0.56, 0.24);
    const halberd = createHalberd();
    halberd.position.set(0.28, 0.54, 0.16);
    halberd.rotation.x = Math.PI * 0.42;

    const gear = new THREE.Group();
    gear.add(shield, halberd);
    gear.scale.setScalar(0.01);
    attacker.add(gear);

    soundEngine.playPawnCapture('windup');
    let bashed = false;
    let thrustHit = false;
    const launchVel = flatDir.clone().multiplyScalar(5.8).add(new THREE.Vector3(0, 6.8, 0));
    const vPos = victim.position.clone();

    await this._runTask((elapsed, dt) => {
      // Phase 1: Raise heater shield & level halberd (0..0.38s)
      if (elapsed < 0.38) {
        const t = easeOutCubic(elapsed / 0.38);
        attacker.rotation.y = yaw;
        attacker.rotation.x = -0.18 * t;
        gear.scale.setScalar(0.01 + t * 0.99);
        attacker.position.copy(startPos).addScaledVector(flatDir, -0.18 * t);
        return false;
      }

      // Phase 2: Shield-bash advance (0.38..0.68s)
      if (elapsed < 0.68) {
        const t = easeInCubic((elapsed - 0.38) / 0.3);
        const bashPos = startPos.clone().lerp(victimPos, 0.62);
        attacker.position.lerpVectors(startPos.clone().addScaledVector(flatDir, -0.18), bashPos, t);
        shield.position.z = 0.24 + t * 0.22;
        halberd.position.z = 0.16 - t * 0.2;
        return false;
      }

      if (!bashed) {
        bashed = true;
        soundEngine.playShieldBash();
        this.board.addScreenShake(0.2);
        this._spawnSparks(victimPos.clone().add(new THREE.Vector3(0, 0.55, 0)), 18, '#ffbe55');
        this._spawnDust(victimPos, 8);
      }

      // Phase 3: Halberd pike thrust & upward cleave (0.68..0.94s)
      if (elapsed < 0.94) {
        const t = easeOutCubic((elapsed - 0.68) / 0.26);
        const bashPos = startPos.clone().lerp(victimPos, 0.62);
        const strikePos = startPos.clone().lerp(victimPos, 0.84);
        attacker.position.lerpVectors(bashPos, strikePos, t);
        attacker.rotation.x = -0.18 + t * 0.48;
        halberd.position.z = -0.04 + t * 0.72;
        halberd.rotation.x = Math.PI * 0.42 - t * 0.35;
        victim.rotation.x = -0.25 * t;
        return false;
      }

      if (!thrustHit) {
        thrustHit = true;
        soundEngine.playSwordClash(1.1);
        this.board.addScreenShake(0.32);
        this._spawnFlashLight(victimPos, '#ffbe66', 24, 0.32);
        this._spawnSteelSlash(victimPos, 0.3, yaw, -0.4, '#f8e6c2', 0.26);
        this._spawnSparks(victimPos.clone().add(new THREE.Vector3(0, 0.65, 0)), 28, '#ffc864');
        this._spawnDebris(victimPos, victimColor, 10, flatDir, { speed: 3.4, upSpeed: 4.5 });
      }

      // Phase 4: Victim tumbles away & Pawn marches onto square (0.94..1.65s)
      const t4 = clamp01((elapsed - 0.94) / 0.71);
      launchVel.y -= 15.5 * dt;
      vPos.addScaledVector(launchVel, dt);
      victim.position.copy(vPos);
      victim.rotation.x += 10.5 * dt;
      victim.rotation.z += 6.5 * dt;
      victim.scale.setScalar(Math.max(0.01, 1 - Math.max(0, (t4 - 0.42) / 0.58)));

      const strikePos = startPos.clone().lerp(victimPos, 0.84);
      attacker.position.lerpVectors(strikePos, landingPos, easeOutCubic(clamp01(t4 * 1.4)));
      attacker.rotation.x = 0.3 * (1 - clamp01(t4 * 1.6));
      gear.scale.setScalar(Math.max(0.001, 1 - Math.max(0, (t4 - 0.35) * 1.8)));

      if (t4 >= 1) {
        attacker.remove(gear);
        this._disposeGroup(gear);
        return true;
      }
      return false;
    });
  }

  /**
   * 2. KNIGHT — Tournament Lance Charge
   * Lowers a striped wooden jousting lance with steel vamplate, rears up,
   * gallops in a thundering charge arc, and splinters the lance through the foe!
   */
  async _captureKnight({ attacker, victim, attackerColor, victimColor, startPos, victimPos, landingPos, origRotY }) {
    const dir = new THREE.Vector3().subVectors(victimPos, startPos);
    const yaw = Math.atan2(dir.x, dir.z);
    const flatDir = dir.clone().setY(0).normalize();

    const lance = createJoustingLance(attackerColor === 'w' ? '#d9b452' : '#9c242e');
    lance.position.set(0.28, 0.62, 0.05);
    lance.rotation.x = -0.35;
    lance.scale.setScalar(0.01);
    attacker.add(lance);

    const shield = createShield({ accentHex: attackerColor === 'w' ? '#234c8a' : '#8f1d28', scale: 0.9 });
    shield.position.set(-0.28, 0.62, 0.16);
    shield.rotation.y = -0.3;
    shield.scale.setScalar(0.01);
    attacker.add(shield);

    soundEngine.playKnightCapture('windup');
    let impacted = false;
    let dustTimer = 0;

    await this._runTask((elapsed, dt) => {
      // Phase 1: Warhorse rears up & couches jousting lance (0..0.44s)
      if (elapsed < 0.44) {
        const t = easeOutCubic(elapsed / 0.44);
        attacker.rotation.y = yaw;
        attacker.rotation.x = -0.46 * t;
        attacker.position.y = BOARD_Y + 0.18 * t;
        lance.scale.setScalar(0.01 + t * 0.99);
        shield.scale.setScalar(0.01 + t * 0.99);
        lance.rotation.x = -0.35 + t * 0.35;
        return false;
      }

      // Phase 2: Thundering cavalry charge & lance skewering (0.44..0.88s)
      if (elapsed < 0.88) {
        const t = clamp01((elapsed - 0.44) / 0.44);
        const e = easeInCubic(t);
        attacker.position.lerpVectors(startPos, landingPos, e);
        // Galloping stride hop
        attacker.position.y = BOARD_Y + Math.abs(Math.sin(t * Math.PI * 2.5)) * 0.55;
        attacker.rotation.x = -0.46 + t * 0.72;

        dustTimer += dt;
        if (dustTimer > 0.06) {
          dustTimer = 0;
          this._spawnDust(attacker.position.clone(), 3, '#c2b8a3');
        }
        return false;
      }

      if (!impacted) {
        impacted = true;
        soundEngine.playKnightCapture('impact');
        this.board.addScreenShake(0.55);
        this._spawnFlashLight(victimPos, '#ffbd59', 30, 0.4);
        this._spawnShockwaveRing(victimPos, '#e6b868', 2.6, 0.5, 0.07);
        this._spawnSparks(victimPos.clone().add(new THREE.Vector3(0, 0.65, 0)), 34, '#ffca6b');
        this._spawnWoodSplinters(victimPos.clone().add(new THREE.Vector3(0, 0.65, 0)), 18, flatDir);
        this._spawnDust(victimPos, 14);
        this._spawnDebris(victimPos, victimColor, 20, flatDir, { speed: 5.4, upSpeed: 5.8 });
        victim.visible = false;
        lance.visible = false;
      }

      // Phase 3: Reins pull back & settle cleanly (0.88..1.52s)
      const t3 = clamp01((elapsed - 0.88) / 0.64);
      const recoil = Math.sin(clamp01(t3 * 2) * Math.PI) * 0.2;
      attacker.position.copy(landingPos).addScaledVector(flatDir, recoil);
      attacker.position.y = BOARD_Y;
      attacker.rotation.x = 0.26 * (1 - easeOutCubic(t3));
      attacker.rotation.y = yaw + (origRotY - yaw) * easeInOutCubic(t3);
      shield.scale.setScalar(Math.max(0.001, 1 - t3 * 2.0));

      if (t3 >= 1) {
        attacker.remove(lance);
        attacker.remove(shield);
        this._disposeGroup(lance);
        this._disposeGroup(shield);
        return true;
      }
      return false;
    });
  }

  /**
   * 3. BISHOP — Inquisitor's Flanged Mace Smash
   * Advances with a gilded medieval war mace, hoists it high overhead,
   * and brings it crashing straight down onto the enemy with a crushing iron impact!
   */
  async _captureBishop({ attacker, victim, victimColor, startPos, victimPos, landingPos, origRotY }) {
    const dir = new THREE.Vector3().subVectors(victimPos, startPos);
    const yaw = Math.atan2(dir.x, dir.z);
    const flatDir = dir.clone().setY(0).normalize();
    const strikePos = victimPos.clone().addScaledVector(flatDir, -0.92);

    const macePivot = new THREE.Group();
    macePivot.position.set(0.32, 0.85, 0.12);
    const mace = createWarMace();
    macePivot.add(mace);
    macePivot.scale.setScalar(0.01);
    attacker.add(macePivot);

    soundEngine.playBishopCapture('windup');
    let smashed = false;

    await this._runTask((elapsed) => {
      // Phase 1: Stride into range & hoist flanged mace high overhead (0..0.56s)
      if (elapsed < 0.56) {
        const t = easeInOutCubic(elapsed / 0.56);
        attacker.rotation.y = yaw;
        attacker.position.lerpVectors(startPos, strikePos, t);
        attacker.position.y = BOARD_Y + Math.sin(t * Math.PI) * 0.22;
        macePivot.scale.setScalar(0.01 + easeOutCubic(clamp01(t * 1.6)) * 0.99);
        // Wind up back overhead
        macePivot.rotation.x = -0.95 * t;
        attacker.rotation.x = -0.22 * t;
        return false;
      }

      // Phase 2: Crushing downward overhead mace slam (0.56..0.78s)
      if (elapsed < 0.78) {
        const t = easeInCubic((elapsed - 0.56) / 0.22);
        macePivot.rotation.x = -0.95 + t * 2.55;
        attacker.rotation.x = -0.22 + t * 0.52;
        return false;
      }

      if (!smashed) {
        smashed = true;
        soundEngine.playBishopCapture('impact');
        this.board.addScreenShake(0.62);
        this._spawnFlashLight(victimPos, '#ffcb6b', 34, 0.45);
        this._spawnShockwaveRing(victimPos, '#e8c468', 2.8, 0.55, 0.06);
        this._spawnSparks(victimPos.clone().add(new THREE.Vector3(0, 0.45, 0)), 36, '#ffd275');
        this._spawnDust(victimPos, 18, '#bdb4a4');
        this._spawnDebris(victimPos, victimColor, 24, null, { speed: 4.8, upSpeed: 5.5, chunkScale: 1.05 });
        victim.visible = false;
      }

      // Phase 3: Recover & claim the square (0.78..1.48s)
      const t3 = clamp01((elapsed - 0.78) / 0.7);
      const e3 = easeInOutCubic(t3);
      attacker.position.lerpVectors(strikePos, landingPos, e3);
      attacker.rotation.x = 0.3 * (1 - e3);
      macePivot.rotation.x = 1.6 * (1 - e3 * 0.65);
      macePivot.scale.setScalar(Math.max(0.001, 1 - Math.max(0, (t3 - 0.4) * 1.7)));

      if (t3 >= 1) {
        attacker.remove(macePivot);
        this._disposeGroup(macePivot);
        return true;
      }
      return false;
    });
  }

  /**
   * 4. ROOK — Siege Catapult Barrage
   * Deploys a wooden medieval mangonel catapult atop the tower battlements,
   * launches a flaming iron-banded boulder in a high ballistic arc that demolishes
   * the target, then rolls forward onto the ruined square!
   */
  async _captureRook({ attacker, victim, victimColor, startPos, victimPos, landingPos }) {
    const dir = new THREE.Vector3().subVectors(victimPos, startPos);
    const yaw = Math.atan2(dir.x, dir.z);

    const { group: catapult, armPivot } = createSiegeCatapult();
    catapult.position.set(0, 1.04, 0);
    catapult.scale.setScalar(0.01);
    attacker.add(catapult);

    const boulder = createSiegeBoulder();
    boulder.visible = false;
    this.board.fxGroup.add(boulder);

    soundEngine.playRookCapture('windup');
    let launched = false;
    let impacted = false;
    let trailTimer = 0;

    const launchOrigin = startPos.clone().add(new THREE.Vector3(0, 2.05, 0));
    const impactTarget = victimPos.clone().add(new THREE.Vector3(0, 0.35, 0));

    await this._runTask((elapsed, dt) => {
      // Phase 1: Deploy catapult & winch arm back (0..0.46s)
      if (elapsed < 0.46) {
        const t = easeOutCubic(elapsed / 0.46);
        attacker.rotation.y = yaw;
        catapult.scale.setScalar(0.01 + t * 0.99);
        armPivot.rotation.x = -1.25 * t;
        return false;
      }

      // Phase 2: Catapult arm snaps forward & launches flaming boulder (0.46..1.04s)
      if (elapsed < 1.04) {
        const t = clamp01((elapsed - 0.46) / 0.58);
        if (!launched) {
          launched = true;
          boulder.visible = true;
          soundEngine.playWoodSplinter();
          this.board.addScreenShake(0.18);
        }
        armPivot.rotation.x = -1.25 + easeOutCubic(clamp01(t * 4.5)) * 1.65;

        // Parabolic siege boulder trajectory
        boulder.position.lerpVectors(launchOrigin, impactTarget, t);
        boulder.position.y += Math.sin(t * Math.PI) * 3.1;
        boulder.rotation.x += dt * 9;
        boulder.rotation.z += dt * 6;

        trailTimer += dt;
        if (trailTimer > 0.03) {
          trailTimer = 0;
          this._spawnSparks(boulder.position.clone(), 2, '#ff7b29', {
            speedMin: 0.4,
            speedMax: 1.4,
            upBias: 0.6,
            gravity: -2.0,
            size: 0.065,
            lifeMin: 0.2,
            lifeMax: 0.4,
            bounce: false,
          });
        }
        return false;
      }

      // Boulder impact!
      if (!impacted) {
        impacted = true;
        boulder.visible = false;
        soundEngine.playRookCapture('impact');
        this.board.addScreenShake(0.75);
        this._spawnFlashLight(victimPos, '#ff7e29', 42, 0.55);
        this._spawnShockwaveRing(victimPos, '#ff8c38', 3.4, 0.6, 0.06);
        this._spawnSparks(victimPos.clone().add(new THREE.Vector3(0, 0.4, 0)), 44, '#ff9838');
        this._spawnDust(victimPos, 22, '#9e9588');
        this._spawnDebris(victimPos, victimColor, 28, null, { speed: 5.5, upSpeed: 6.4, chunkScale: 1.15 });
        victim.visible = false;
      }

      // Phase 3: Stow catapult & Rook advances like a siege tower (1.04..1.66s)
      const t3 = clamp01((elapsed - 1.04) / 0.62);
      const e3 = easeInOutCubic(t3);
      catapult.scale.setScalar(Math.max(0.001, 1 - t3 * 2.4));
      attacker.position.lerpVectors(startPos, landingPos, e3);
      // Heavy stone rumble wobble while advancing
      attacker.position.y = BOARD_Y + Math.abs(Math.sin(t3 * Math.PI * 3)) * 0.06;

      if (t3 >= 1) {
        attacker.remove(catapult);
        this.board.fxGroup.remove(boulder);
        this._disposeGroup(catapult);
        this._disposeGroup(boulder);
        return true;
      }
      return false;
    });
  }

  /**
   * 5. QUEEN — Royal Greatsword Flourish
   * Draws a gleaming gilded medieval greatsword, dashes into range, and executes
   * a swift 3-hit fencing combo (left cut, reverse right cut, spinning cleave)!
   */
  async _captureQueen({ attacker, victim, victimColor, startPos, victimPos, landingPos, origRotY }) {
    const dir = new THREE.Vector3().subVectors(victimPos, startPos);
    const yaw = Math.atan2(dir.x, dir.z);
    const flatDir = dir.clone().setY(0).normalize();
    const combatPos = victimPos.clone().addScaledVector(flatDir, -1.0);

    const swordPivot = new THREE.Group();
    swordPivot.position.set(0.32, 0.86, 0.14);
    const sword = createSword({ length: 1.38, width: 0.095, guardWidth: 0.4, goldHilt: true });
    swordPivot.add(sword);
    swordPivot.scale.setScalar(0.01);
    attacker.add(swordPivot);

    soundEngine.playQueenCapture('windup');
    let hit1 = false;
    let hit2 = false;
    let hit3 = false;

    await this._runTask((elapsed) => {
      // Phase 1: Dash into fencing range & unsheathe royal greatsword (0..0.44s)
      if (elapsed < 0.44) {
        const t = easeInOutCubic(elapsed / 0.44);
        attacker.rotation.y = yaw;
        attacker.position.lerpVectors(startPos, combatPos, t);
        attacker.position.y = BOARD_Y + Math.sin(t * Math.PI) * 0.28;
        swordPivot.scale.setScalar(0.01 + easeOutCubic(clamp01(t * 1.5)) * 0.99);
        swordPivot.rotation.set(-0.4, 0.6, -0.5);
        return false;
      }

      // Phase 2: Slash 1 — Diagonal right-to-left steel cut (0.44..0.72s)
      if (elapsed < 0.72) {
        const t = easeOutCubic((elapsed - 0.44) / 0.28);
        swordPivot.rotation.set(0.95, 0.9 - t * 2.1, -0.6 + t * 1.2);
        attacker.rotation.y = yaw - 0.35 + t * 0.7;
        if (!hit1 && t > 0.45) {
          hit1 = true;
          soundEngine.playSwordClash(1.22);
          this.board.addScreenShake(0.18);
          this._spawnSteelSlash(victimPos, 0.4, yaw, 0.5, '#fff0d1', 0.26);
          this._spawnSparks(victimPos.clone().add(new THREE.Vector3(0, 0.8, 0)), 18, '#ffd478');
          victim.rotation.z = 0.18;
        }
        return false;
      }

      // Phase 3: Slash 2 — Reverse left-to-right parry cut (0.72..0.98s)
      if (elapsed < 0.98) {
        const t = easeOutCubic((elapsed - 0.72) / 0.26);
        swordPivot.rotation.set(1.05, -1.2 + t * 2.2, 0.6 - t * 1.2);
        attacker.rotation.y = yaw + 0.35 - t * 0.7;
        if (!hit2 && t > 0.45) {
          hit2 = true;
          soundEngine.playSwordClash(1.08);
          this.board.addScreenShake(0.2);
          this._spawnSteelSlash(victimPos, -0.45, yaw, -0.6, '#ffd699', 0.26);
          this._spawnSparks(victimPos.clone().add(new THREE.Vector3(0, 0.75, 0)), 18, '#ffba5c');
          victim.rotation.z = -0.22;
        }
        return false;
      }

      // Phase 4: Spinning execution cleave — slices victim's head clean off! (0.98..1.30s)
      if (elapsed < 1.30) {
        const t = easeInOutCubic((elapsed - 0.98) / 0.32);
        attacker.rotation.y = yaw + t * Math.PI * 2;
        swordPivot.rotation.set(1.35, 0.2, 0);
        if (!hit3 && t > 0.52) {
          hit3 = true;
          soundEngine.playQueenCapture('impact');
          this.board.addScreenShake(0.5);
          this._spawnFlashLight(victimPos, '#ffbe66', 24, 0.35);
          this._spawnSteelSlash(victimPos, Math.PI / 2, 0, 0, '#ffe8ba', 0.3);
          this._spawnSparks(victimPos.clone().add(new THREE.Vector3(0, 0.85, 0)), 32, '#ffd275');
          this._spawnCrimsonBurst(victimPos.clone().add(new THREE.Vector3(0, 0.85, 0)), 18);
          this._beheadVictim(victim, flatDir);
          this._unhorseRider(victim, flatDir);
          this._spawnDebris(victimPos, victimColor, 10, flatDir, { speed: 3.6, upSpeed: 4.2 });
        }
        return false;
      }

      // Phase 5: Headless body topples over as Queen steps onto throne square (1.30..1.85s)
      const t5 = clamp01((elapsed - 1.30) / 0.55);
      const e5 = easeInOutCubic(t5);
      // Topple the headless body onto its side
      victim.rotation.z = easeInCubic(clamp01(t5 * 1.8)) * (Math.PI * 0.48);
      victim.position.y = BOARD_Y + 0.14 * easeInCubic(clamp01(t5 * 1.8));
      victim.scale.setScalar(Math.max(0.01, 1 - Math.max(0, (t5 - 0.58) / 0.42)));

      attacker.position.lerpVectors(combatPos, landingPos, e5);
      attacker.rotation.y = yaw + (origRotY - yaw) * e5;
      swordPivot.rotation.set(0, 0, 0);
      swordPivot.scale.setScalar(Math.max(0.001, 1 - t5 * 1.9));

      if (t5 >= 1) {
        attacker.remove(swordPivot);
        this._disposeGroup(swordPivot);
        return true;
      }
      return false;
    });
  }

  /**
   * 6. KING — Sovereign Claymore Cleave
   * Marches forward with solemn royal authority, draws a towering two-handed
   * Sovereign Claymore, raises it in salute, and delivers a crushing downward cleave!
   */
  async _captureKing({ attacker, victim, victimColor, startPos, victimPos, landingPos, origRotY }) {
    const dir = new THREE.Vector3().subVectors(victimPos, startPos);
    const yaw = Math.atan2(dir.x, dir.z);
    const flatDir = dir.clone().setY(0).normalize();
    const strikePos = victimPos.clone().addScaledVector(flatDir, -0.95);

    const claymorePivot = new THREE.Group();
    claymorePivot.position.set(0, 1.0, 0.25);
    const claymore = createSword({ length: 1.65, width: 0.125, guardWidth: 0.52, goldHilt: true });
    claymorePivot.add(claymore);
    claymorePivot.scale.setScalar(0.01);
    attacker.add(claymorePivot);

    soundEngine.playKingCapture('windup');
    let cleaved = false;

    await this._runTask((elapsed) => {
      // Phase 1: Solemn advance & raise Sovereign Claymore high (0..0.62s)
      if (elapsed < 0.62) {
        const t = easeInOutCubic(elapsed / 0.62);
        attacker.rotation.y = yaw;
        attacker.position.lerpVectors(startPos, strikePos, t);
        claymorePivot.scale.setScalar(0.01 + easeOutCubic(clamp01(t * 1.5)) * 0.99);
        claymorePivot.rotation.x = -0.88 * t;
        attacker.rotation.x = -0.16 * t;
        return false;
      }

      // Phase 2: Thunderous overhead Claymore Cleave (0.62..0.86s)
      if (elapsed < 0.86) {
        const t = easeInCubic((elapsed - 0.62) / 0.24);
        claymorePivot.rotation.x = -0.88 + t * 2.52;
        attacker.rotation.x = -0.16 + t * 0.44;
        return false;
      }

      if (!cleaved) {
        cleaved = true;
        soundEngine.playKingCapture('impact');
        this.board.addScreenShake(0.68);
        this._spawnFlashLight(victimPos, '#ffd573', 28, 0.4);
        this._spawnSteelSlash(victimPos, 0, yaw + Math.PI / 2, -0.3, '#ffe7a3', 0.32);
        this._spawnSparks(victimPos.clone().add(new THREE.Vector3(0, 0.75, 0)), 36, '#ffd670');
        this._spawnCrimsonBurst(victimPos.clone().add(new THREE.Vector3(0, 0.8, 0)), 20);
        this._spawnDust(victimPos, 16, '#b8a890');
        // Slice the victim's head clean off and send it bouncing across the oak board!
        this._beheadVictim(victim, flatDir);
        this._unhorseRider(victim, flatDir);
        this._spawnDebris(victimPos, victimColor, 14, flatDir, { speed: 4.2, upSpeed: 5.0 });
      }

      // Phase 3: Headless body topples over; King claims the conquered square (0.86..1.72s)
      const t3 = clamp01((elapsed - 0.86) / 0.86);
      victim.rotation.x = easeInCubic(clamp01(t3 * 2.0)) * (Math.PI * 0.48);
      victim.position.y = BOARD_Y + 0.14 * easeInCubic(clamp01(t3 * 2.0));
      victim.scale.setScalar(Math.max(0.01, 1 - Math.max(0, (t3 - 0.55) / 0.45)));

      const stepT = easeInOutCubic(clamp01((t3 - 0.25) / 0.75));
      attacker.position.lerpVectors(strikePos, landingPos, stepT);
      attacker.rotation.x = 0.28 * (1 - stepT);
      attacker.rotation.y = yaw + (origRotY - yaw) * stepT;
      claymorePivot.scale.setScalar(Math.max(0.001, 1 - Math.max(0, (t3 - 0.42) * 1.8)));

      if (t3 >= 1) {
        attacker.remove(claymorePivot);
        this._disposeGroup(claymorePivot);
        return true;
      }
      return false;
    });
  }

  // =========================================================================
  // THE 8 UNIQUE PIECE-VS-PIECE MEDIEVAL DUEL ANIMATIONS
  // =========================================================================

  /**
   * DUEL 1: BISHOP × KNIGHT — Crozier Unhorse & Horse-Head Beheading
   * The mounted Knight rears up to charge, the Bishop hooks the armored rider clean off
   * the saddle onto the wooden board, then draws a heavy steel broadsword and slices the
   * horse's head clean off so it tumbles and bounces across the oak squares!
   */
  async _duelBishopTakesKnight({ attacker, victim, victimColor, startPos, victimPos, landingPos, origRotY }) {
    const dir = new THREE.Vector3().subVectors(victimPos, startPos);
    const yaw = Math.atan2(dir.x, dir.z);
    const flatDir = dir.clone().setY(0).normalize();
    const engagePos = victimPos.clone().addScaledVector(flatDir, -1.22);

    const hookPivot = new THREE.Group();
    hookPivot.position.set(-0.28, 0.72, 0.12);
    hookPivot.add(createCrozierHook());
    hookPivot.scale.setScalar(0.01);
    attacker.add(hookPivot);

    // Heavy execution broadsword for slicing the horse's head off!
    const swordPivot = new THREE.Group();
    swordPivot.position.set(0.32, 0.86, 0.14);
    swordPivot.add(createSword({ length: 1.45, width: 0.11, guardWidth: 0.42, goldHilt: true }));
    swordPivot.scale.setScalar(0.01);
    attacker.add(swordPivot);

    // Defending mounted Knight raises a jousting lance!
    const defLance = createJoustingLance(victimColor === 'w' ? '#d9b452' : '#9c242e');
    defLance.position.set(0.25, 0.62, 0.05);
    victim.add(defLance);
    victim.rotation.y = yaw + Math.PI;

    soundEngine.playKnightCapture('windup');
    let snagged = false;
    let unhorsed = false;
    let beheaded = false;

    await this._runTask((elapsed) => {
      // Phase 1: Bishop glides in with billhook; mounted Knight rears up (0..0.48s)
      if (elapsed < 0.48) {
        const t = easeOutCubic(elapsed / 0.48);
        attacker.rotation.y = yaw;
        attacker.position.lerpVectors(startPos, engagePos, t);
        hookPivot.scale.setScalar(0.01 + t * 0.99);
        hookPivot.rotation.x = Math.PI * 0.42 * t;
        victim.rotation.x = -0.52 * t;
        victim.position.y = BOARD_Y + 0.55 * t;
        return false;
      }

      // Phase 2: Bishop snags & yanks the armored rider clean off the horse! (0.48..0.92s)
      if (elapsed < 0.92) {
        const t = clamp01((elapsed - 0.48) / 0.44);
        if (!snagged) {
          snagged = true;
          soundEngine.playSwordClash(0.95);
          this._spawnSparks(victimPos.clone().add(new THREE.Vector3(0, 1.0, 0)), 18, '#ffd275');
        }
        hookPivot.rotation.x = Math.PI * 0.42 - easeInOutCubic(t) * 0.68;
        hookPivot.rotation.z = easeInOutCubic(t) * 0.55;

        const fallT = easeInCubic(t);
        victim.position.y = BOARD_Y + 0.55 * (1 - fallT);
        victim.rotation.x = -0.52 * (1 - fallT);

        if (!unhorsed && t > 0.42) {
          unhorsed = true;
          soundEngine.playShieldBash();
          this.board.addScreenShake(0.32);
          this._unhorseRider(victim, flatDir);
          this._spawnWoodSplinters(victimPos.clone().add(new THREE.Vector3(0, 0.5, 0)), 12);
          defLance.visible = false;
        }
        return false;
      }

      // Phase 3: Bishop draws broadsword & swings horizontally to slice the horse's head off! (0.92..1.42s)
      if (elapsed < 1.42) {
        const t = clamp01((elapsed - 0.92) / 0.5);
        hookPivot.scale.setScalar(Math.max(0.001, 1 - t * 3.0));
        swordPivot.scale.setScalar(easeOutCubic(clamp01(t * 2.6)));
        const stepIn = victimPos.clone().addScaledVector(flatDir, -0.84);
        attacker.position.lerpVectors(engagePos, stepIn, easeOutCubic(clamp01(t * 1.4)));

        if (t < 0.56) {
          const w = easeOutCubic(t / 0.56);
          swordPivot.rotation.set(1.25, -1.1 * w, -0.35);
          attacker.rotation.y = yaw - 0.45 * w;
        } else {
          const s = easeInCubic((t - 0.56) / 0.44);
          swordPivot.rotation.set(1.3, -1.1 + s * 2.6, -0.35 + s * 0.7);
          attacker.rotation.y = yaw - 0.45 + s * 0.95;
        }
        return false;
      }

      // Decapitation impact: Horse's head is sliced clean off and bounces across the oak board!
      if (!beheaded) {
        beheaded = true;
        soundEngine.playDecapitate();
        this.board.addScreenShake(0.58);
        this._spawnFlashLight(victimPos, '#ffbe66', 26, 0.35);
        this._spawnSteelSlash(victimPos, Math.PI / 2, 0, 0, '#fff0cc', 0.32);
        this._spawnSparks(victimPos.clone().add(new THREE.Vector3(0, 0.85, 0)), 30, '#ffd275');
        this._spawnCrimsonBurst(victimPos.clone().add(new THREE.Vector3(0, 0.82, 0)), 22);
        this._spawnDust(victimPos, 14);
        this._beheadVictim(victim, flatDir);
      }

      // Phase 4: Headless horse body topples onto its side while Bishop claims the square (1.42..2.02s)
      const t4 = clamp01((elapsed - 1.42) / 0.6);
      victim.rotation.z = easeInCubic(clamp01(t4 * 1.9)) * (Math.PI * 0.48);
      victim.position.y = BOARD_Y + 0.14 * easeInCubic(clamp01(t4 * 1.9));
      victim.scale.setScalar(Math.max(0.01, 1 - Math.max(0, (t4 - 0.58) / 0.42)));

      const stepIn = victimPos.clone().addScaledVector(flatDir, -0.84);
      attacker.position.lerpVectors(stepIn, landingPos, easeInOutCubic(t4));
      attacker.rotation.y = yaw + (origRotY - yaw) * easeInOutCubic(t4);
      swordPivot.scale.setScalar(Math.max(0.001, 1 - t4 * 2.0));

      if (t4 >= 1) {
        attacker.remove(hookPivot, swordPivot);
        victim.remove(defLance);
        this._disposeGroup(hookPivot);
        this._disposeGroup(swordPivot);
        this._disposeGroup(defLance);
        return true;
      }
      return false;
    });
  }

  /**
   * DUEL 2: KNIGHT × KNIGHT — Grand Tournament Joust
   * Both Knights lower striped jousting lances & heater shields, gallop head-on
   * into a thunderous joust clash, and the defending Knight is unhorsed in a storm of splinters!
   */
  async _duelKnightJoust({ attacker, victim, attackerColor, victimColor, startPos, victimPos, landingPos, origRotY }) {
    const dir = new THREE.Vector3().subVectors(victimPos, startPos);
    const yaw = Math.atan2(dir.x, dir.z);
    const flatDir = dir.clone().setY(0).normalize();
    const clashPoint = startPos.clone().lerp(victimPos, 0.56);

    const aLance = createJoustingLance(attackerColor === 'w' ? '#d9b452' : '#9c242e');
    aLance.position.set(0.28, 0.62, 0.05);
    const aShield = createShield({ accentHex: attackerColor === 'w' ? '#234c8a' : '#8f1d28', scale: 0.9 });
    aShield.position.set(-0.28, 0.62, 0.16);
    attacker.add(aLance, aShield);

    const vLance = createJoustingLance(victimColor === 'w' ? '#d9b452' : '#9c242e');
    vLance.position.set(0.28, 0.62, 0.05);
    const vShield = createShield({ accentHex: victimColor === 'w' ? '#234c8a' : '#8f1d28', scale: 0.9 });
    vShield.position.set(-0.28, 0.62, 0.16);
    victim.add(vLance, vShield);

    soundEngine.playKnightCapture('windup');
    let clashed = false;
    const vLaunch = flatDir.clone().multiplyScalar(6.5).add(new THREE.Vector3(0, 6.2, 0));
    const vFlyPos = new THREE.Vector3();

    await this._runTask((elapsed, dt) => {
      // Phase 1: Both Knights square off & couch lances (0..0.38s)
      if (elapsed < 0.38) {
        const t = easeOutCubic(elapsed / 0.38);
        attacker.rotation.y = yaw;
        victim.rotation.y = yaw + Math.PI;
        attacker.rotation.x = -0.35 * t;
        victim.rotation.x = -0.35 * t;
        return false;
      }

      // Phase 2: Head-on tournament joust gallop! (0.38..0.84s)
      if (elapsed < 0.84) {
        const t = easeInCubic((elapsed - 0.38) / 0.46);
        attacker.position.lerpVectors(startPos, clashPoint.clone().addScaledVector(flatDir, -0.45), t);
        victim.position.lerpVectors(victimPos, clashPoint.clone().addScaledVector(flatDir, 0.45), t);
        attacker.position.y = BOARD_Y + Math.abs(Math.sin(t * Math.PI * 3)) * 0.35;
        victim.position.y = BOARD_Y + Math.abs(Math.sin(t * Math.PI * 3)) * 0.35;
        attacker.rotation.x = -0.35 + t * 0.55;
        victim.rotation.x = -0.35 + t * 0.55;
        return false;
      }

      if (!clashed) {
        clashed = true;
        vFlyPos.copy(victim.position);
        soundEngine.playWoodSplinter();
        soundEngine.playSwordClash(0.85);
        this.board.addScreenShake(0.66);
        this._spawnFlashLight(clashPoint, '#ffca66', 28, 0.38);
        this._spawnSparks(clashPoint.clone().add(new THREE.Vector3(0, 0.7, 0)), 38, '#ffd275');
        this._spawnWoodSplinters(clashPoint.clone().add(new THREE.Vector3(0, 0.7, 0)), 26, flatDir);
        this._spawnDust(clashPoint, 16);
        // Knock the defending armored rider right out of the saddle!
        this._unhorseRider(victim, flatDir);
        this._spawnDebris(clashPoint, victimColor, 10, flatDir, { speed: 4.5, upSpeed: 5.0 });
        aLance.visible = false;
        vLance.visible = false;
      }

      // Phase 3: Defending Knight unhorsed & sent flying; victor rides to landing square (0.84..1.60s)
      const t3 = clamp01((elapsed - 0.84) / 0.76);
      vLaunch.y -= 16 * dt;
      vFlyPos.addScaledVector(vLaunch, dt);
      victim.position.copy(vFlyPos);
      victim.rotation.x += 9.5 * dt;
      victim.rotation.z += 7.0 * dt;
      victim.scale.setScalar(Math.max(0.01, 1 - Math.max(0, (t3 - 0.42) / 0.58)));

      attacker.position.lerpVectors(
        clashPoint.clone().addScaledVector(flatDir, -0.45),
        landingPos,
        easeOutCubic(clamp01(t3 * 1.25))
      );
      attacker.position.y = BOARD_Y;
      attacker.rotation.x = 0.2 * (1 - t3);
      attacker.rotation.y = yaw + (origRotY - yaw) * easeInOutCubic(t3);
      aShield.scale.setScalar(Math.max(0.001, 1 - t3 * 1.8));

      if (t3 >= 1) {
        attacker.remove(aLance, aShield);
        victim.remove(vLance, vShield);
        this._disposeGroup(aLance);
        this._disposeGroup(aShield);
        this._disposeGroup(vLance);
        this._disposeGroup(vShield);
        return true;
      }
      return false;
    });
  }

  /**
   * DUEL 3: QUEEN × QUEEN — Duel of the Crowns
   * Both Queens draw gilded longswords and lock blades in a dramatic 3-clash
   * medieval swordfight, before the victor disarms her rival and strikes the final blow!
   */
  async _duelQueenSwordfight({ attacker, victim, victimColor, startPos, victimPos, landingPos, origRotY }) {
    const dir = new THREE.Vector3().subVectors(victimPos, startPos);
    const yaw = Math.atan2(dir.x, dir.z);
    const flatDir = dir.clone().setY(0).normalize();
    const duelA = victimPos.clone().addScaledVector(flatDir, -1.05);

    const aPivot = new THREE.Group();
    aPivot.position.set(0.32, 0.88, 0.14);
    aPivot.add(createSword({ length: 1.38, width: 0.09, guardWidth: 0.38, goldHilt: true }));
    attacker.add(aPivot);

    const vPivot = new THREE.Group();
    vPivot.position.set(0.32, 0.88, 0.14);
    const vSword = createSword({ length: 1.38, width: 0.09, guardWidth: 0.38, goldHilt: true });
    vPivot.add(vSword);
    victim.add(vPivot);

    // Detached flying sword for the disarm moment!
    const disarmedSword = createSword({ length: 1.38, width: 0.09, guardWidth: 0.38, goldHilt: true });
    disarmedSword.visible = false;
    this.board.fxGroup.add(disarmedSword);
    const disarmVel = new THREE.Vector3(-flatDir.z * 3.8, 6.2, flatDir.x * 3.8);

    soundEngine.playSwordDraw();
    let clash1 = false;
    let clash2 = false;
    let disarmed = false;
    let finalHit = false;
    const midClash = duelA.clone().lerp(victimPos, 0.5).add(new THREE.Vector3(0, 0.95, 0));

    await this._runTask((elapsed, dt) => {
      // Phase 1: Both Queens draw swords & step into duel stance (0..0.42s)
      if (elapsed < 0.42) {
        const t = easeInOutCubic(elapsed / 0.42);
        attacker.rotation.y = yaw;
        victim.rotation.y = yaw + Math.PI;
        attacker.position.lerpVectors(startPos, duelA, t);
        aPivot.rotation.set(0.55 * t, -0.35 * t, 0.25 * t);
        vPivot.rotation.set(0.55 * t, -0.35 * t, 0.25 * t);
        return false;
      }

      // Phase 2: Clash 1 & Clash 2 — sparks flying on locked steel! (0.42..1.02s)
      if (elapsed < 1.02) {
        const t = (elapsed - 0.42) / 0.6;
        const swing = Math.sin(t * Math.PI * 2);
        aPivot.rotation.set(0.85, swing * 0.9, swing * 0.45);
        vPivot.rotation.set(0.85, -swing * 0.9, -swing * 0.45);

        if (!clash1 && t > 0.22) {
          clash1 = true;
          soundEngine.playSwordClash(1.25);
          this.board.addScreenShake(0.18);
          this._spawnSparks(midClash, 22, '#ffe082');
          this._spawnSteelSlash(midClash.clone().setY(0), 0.3, yaw, 0.5, '#fff0d1', 0.22);
        }
        if (!clash2 && t > 0.68) {
          clash2 = true;
          soundEngine.playSwordClash(1.05);
          this.board.addScreenShake(0.22);
          this._spawnSparks(midClash, 26, '#ffcb6b');
          this._spawnSteelSlash(midClash.clone().setY(0), -0.4, yaw, -0.5, '#ffe0a8', 0.22);
        }
        return false;
      }

      // Phase 3: Disarm flick + decisive final lunge! (1.02..1.52s)
      if (elapsed < 1.52) {
        const t = clamp01((elapsed - 1.02) / 0.5);
        if (!disarmed) {
          disarmed = true;
          soundEngine.playSwordClash(1.45);
          vPivot.visible = false;
          disarmedSword.visible = true;
          disarmedSword.position.copy(midClash);
          this._spawnSparks(midClash, 24, '#fff2cc');
        }
        // Animate flying disarmed sword spinning away
        disarmVel.y -= 15 * dt;
        disarmedSword.position.addScaledVector(disarmVel, dt);
        disarmedSword.rotation.x += 13 * dt;
        disarmedSword.rotation.z += 9 * dt;

        // Victorious Queen steps through with decisive final thrust
        if (t > 0.35) {
          const lt = easeInCubic((t - 0.35) / 0.65);
          attacker.position.lerpVectors(duelA, victimPos.clone().addScaledVector(flatDir, -0.35), lt);
          aPivot.rotation.set(Math.PI * 0.52, 0, 0);
        }
        return false;
      }

      if (!finalHit) {
        finalHit = true;
        soundEngine.playQueenCapture('impact');
        this.board.addScreenShake(0.55);
        this._spawnFlashLight(victimPos, '#ffbe66', 26, 0.35);
        this._spawnSteelSlash(victimPos, Math.PI / 2, 0, 0, '#fff0cc', 0.3);
        this._spawnSparks(victimPos.clone().add(new THREE.Vector3(0, 0.9, 0)), 34, '#ffd275');
        this._spawnCrimsonBurst(victimPos.clone().add(new THREE.Vector3(0, 0.9, 0)), 20);
        this._beheadVictim(victim, flatDir);
      }

      // Phase 4: Rival Queen topples over as victor claims throne square (1.52..2.06s)
      const t4 = clamp01((elapsed - 1.52) / 0.54);
      victim.rotation.z = easeInCubic(clamp01(t4 * 1.9)) * (Math.PI * 0.48);
      victim.position.y = BOARD_Y + 0.14 * easeInCubic(clamp01(t4 * 1.9));
      victim.scale.setScalar(Math.max(0.01, 1 - Math.max(0, (t4 - 0.58) / 0.42)));

      disarmVel.y -= 15 * dt;
      disarmedSword.position.addScaledVector(disarmVel, dt);
      disarmedSword.visible = t4 < 0.5;

      attacker.position.lerpVectors(
        victimPos.clone().addScaledVector(flatDir, -0.35),
        landingPos,
        easeInOutCubic(t4)
      );
      attacker.rotation.y = yaw + (origRotY - yaw) * easeInOutCubic(t4);
      aPivot.scale.setScalar(Math.max(0.001, 1 - t4 * 2.0));

      if (t4 >= 1) {
        attacker.remove(aPivot);
        victim.remove(vPivot);
        this.board.fxGroup.remove(disarmedSword);
        this._disposeGroup(aPivot);
        this._disposeGroup(vPivot);
        this._disposeGroup(disarmedSword);
        return true;
      }
      return false;
    });
  }

  /**
   * DUEL 4: PAWN × QUEEN — Crossbow Regicide
   * The humble Pawn crouches behind a heraldic shield, levels a heavy steel crossbow,
   * and looses a whistling quarrel bolt that topples the mighty Queen!
   */
  async _duelPawnCrossbowQueen({ attacker, victim, attackerColor, victimColor, startPos, victimPos, landingPos, origRotY }) {
    const dir = new THREE.Vector3().subVectors(victimPos, startPos);
    const yaw = Math.atan2(dir.x, dir.z);
    const flatDir = dir.clone().setY(0).normalize();

    const shield = createShield({ accentHex: attackerColor === 'w' ? '#1f4e8c' : '#8f1d28', scale: 1.0 });
    shield.position.set(-0.24, 0.46, 0.34);
    const xbow = createCrossbow();
    xbow.position.set(0.18, 0.62, 0.25);
    const gear = new THREE.Group();
    gear.add(shield, xbow);
    gear.scale.setScalar(0.01);
    attacker.add(gear);

    const bolt = createCrossbowBolt();
    bolt.visible = false;
    bolt.rotation.y = yaw;
    this.board.fxGroup.add(bolt);

    const boltStart = startPos.clone().add(new THREE.Vector3(0, 0.65, 0)).addScaledVector(flatDir, 0.55);
    const boltEnd = victimPos.clone().add(new THREE.Vector3(0, 0.85, 0));

    soundEngine.playSwordDraw();
    let fired = false;
    let struck = false;

    await this._runTask((elapsed) => {
      // Phase 1: Plant shield & aim medieval crossbow (0..0.48s)
      if (elapsed < 0.48) {
        const t = easeOutCubic(elapsed / 0.48);
        attacker.rotation.y = yaw;
        gear.scale.setScalar(0.01 + t * 0.99);
        attacker.scale.set(1.06, 1 - 0.12 * t, 1.06);
        return false;
      }

      // Phase 2: Fire steel crossbow bolt! (0.48..0.72s)
      if (elapsed < 0.72) {
        const t = clamp01((elapsed - 0.48) / 0.24);
        if (!fired) {
          fired = true;
          bolt.visible = true;
          soundEngine.playCrossbow();
          this.board.addScreenShake(0.14);
        }
        bolt.position.lerpVectors(boltStart, boltEnd, t);
        return false;
      }

      if (!struck) {
        struck = true;
        bolt.visible = false;
        soundEngine.playSwordClash(1.3);
        soundEngine.playShieldBash();
        this.board.addScreenShake(0.45);
        this._spawnFlashLight(victimPos, '#ffcb66', 28, 0.38);
        this._spawnSparks(boltEnd, 32, '#ffd275');
        this._spawnDebris(victimPos, victimColor, 20, flatDir, { speed: 4.4, upSpeed: 5.2 });
        victim.visible = false;
      }

      // Phase 3: Pawn marches triumphantly onto the Queen's square (0.72..1.42s)
      const t3 = clamp01((elapsed - 0.72) / 0.7);
      const e3 = easeInOutCubic(t3);
      attacker.scale.set(1, 1, 1);
      attacker.position.lerpVectors(startPos, landingPos, e3);
      attacker.position.y = BOARD_Y + Math.sin(t3 * Math.PI) * 0.18;
      attacker.rotation.y = yaw + (origRotY - yaw) * e3;
      gear.scale.setScalar(Math.max(0.001, 1 - t3 * 2.2));

      if (t3 >= 1) {
        attacker.remove(gear);
        this.board.fxGroup.remove(bolt);
        this._disposeGroup(gear);
        this._disposeGroup(bolt);
        return true;
      }
      return false;
    });
  }

  /**
   * DUEL 5: ROOK × KNIGHT — Iron Portcullis Trap
   * The Knight rears up to vault away, but a heavy spiked iron castle portcullis
   * slams straight down from above, crushing the Knight before the Rook rolls in!
   */
  async _duelRookPortcullisKnight({ attacker, victim, victimColor, startPos, victimPos, landingPos }) {
    const dir = new THREE.Vector3().subVectors(victimPos, startPos);
    const yaw = Math.atan2(dir.x, dir.z);

    const gate = createPortcullis();
    gate.position.set(victimPos.x, 4.8, victimPos.z);
    gate.rotation.y = yaw;
    this.board.fxGroup.add(gate);

    soundEngine.playRookCapture('windup');
    let slammed = false;

    await this._runTask((elapsed) => {
      // Phase 1: Knight rears in alarm while iron portcullis appears above (0..0.42s)
      if (elapsed < 0.42) {
        const t = easeOutCubic(elapsed / 0.42);
        attacker.rotation.y = yaw;
        victim.rotation.x = -0.45 * t;
        gate.position.y = 4.8 - t * 1.4;
        return false;
      }

      // Phase 2: Portcullis drops like a guillotine! (0.42..0.64s)
      if (elapsed < 0.64) {
        const t = easeInCubic((elapsed - 0.42) / 0.22);
        gate.position.y = 3.4 * (1 - t) + 0.08;
        return false;
      }

      if (!slammed) {
        slammed = true;
        soundEngine.playPortcullis();
        this.board.addScreenShake(0.72);
        this._spawnFlashLight(victimPos, '#ffaa44', 32, 0.42);
        this._spawnShockwaveRing(victimPos, '#d87242', 3.0, 0.55, 0.06);
        this._spawnSparks(victimPos.clone().add(new THREE.Vector3(0, 0.35, 0)), 38, '#ffba5c');
        this._spawnDust(victimPos, 20, '#aba293');
        this._spawnDebris(victimPos, victimColor, 26, null, { speed: 5.0, upSpeed: 5.8 });
        victim.visible = false;
      }

      // Phase 3: Portcullis winches back up as Rook rolls onto the square (0.64..1.52s)
      const t3 = clamp01((elapsed - 0.64) / 0.88);
      const liftT = easeInCubic(clamp01((t3 - 0.18) / 0.55));
      gate.position.y = 0.08 + liftT * 5.2;
      gate.visible = liftT < 0.98;

      const rollT = easeInOutCubic(clamp01((t3 - 0.22) / 0.78));
      attacker.position.lerpVectors(startPos, landingPos, rollT);

      if (t3 >= 1) {
        this.board.fxGroup.remove(gate);
        this._disposeGroup(gate);
        return true;
      }
      return false;
    });
  }

  /**
   * DUEL 6: KNIGHT × QUEEN — Cavalry Sabre Vault
   * The Queen raises her sword in guard, but the Knight draws a curved cavalry sabre,
   * vaults right over her blade in a high arc, and delivers a swift downward cleave!
   */
  async _duelKnightSabreQueen({ attacker, victim, victimColor, startPos, victimPos, landingPos, origRotY }) {
    const dir = new THREE.Vector3().subVectors(victimPos, startPos);
    const yaw = Math.atan2(dir.x, dir.z);
    const flatDir = dir.clone().setY(0).normalize();

    const sabrePivot = new THREE.Group();
    sabrePivot.position.set(0.32, 0.78, 0.12);
    sabrePivot.add(createSabre());
    attacker.add(sabrePivot);

    const qSword = createSword({ length: 1.3, width: 0.085, guardWidth: 0.36, goldHilt: true });
    qSword.position.set(0.28, 0.88, 0.2);
    qSword.rotation.x = 0.4;
    victim.add(qSword);
    victim.rotation.y = yaw + Math.PI;

    soundEngine.playKnightCapture('windup');
    let cleaved = false;

    await this._runTask((elapsed) => {
      // Phase 1: Knight vaults high over the Queen's guard with sabre raised (0..0.68s)
      if (elapsed < 0.68) {
        const t = easeInOutCubic(elapsed / 0.68);
        attacker.rotation.y = yaw;
        attacker.position.lerpVectors(startPos, landingPos, t);
        attacker.position.y = BOARD_Y + Math.sin(t * Math.PI) * 3.1;
        sabrePivot.rotation.x = -0.8 + t * 2.4;
        return false;
      }

      if (!cleaved) {
        cleaved = true;
        soundEngine.playDecapitate();
        this.board.addScreenShake(0.55);
        this._spawnFlashLight(victimPos, '#ffd070', 26, 0.35);
        this._spawnSteelSlash(victimPos, 0.25, yaw, -0.5, '#fff0cc', 0.32);
        this._spawnSparks(victimPos.clone().add(new THREE.Vector3(0, 0.9, 0)), 32, '#ffd070');
        this._spawnCrimsonBurst(victimPos.clone().add(new THREE.Vector3(0, 0.9, 0)), 18);
        this._spawnDust(victimPos, 14);
        this._beheadVictim(victim, flatDir);
      }

      // Phase 2: Decapitated Queen topples; mounted Knight lands & sheathes sabre (0.68..1.40s)
      const t2 = clamp01((elapsed - 0.68) / 0.72);
      victim.rotation.z = easeInCubic(clamp01(t2 * 2.0)) * (Math.PI * 0.48);
      victim.scale.setScalar(Math.max(0.01, 1 - Math.max(0, (t2 - 0.52) / 0.48)));
      attacker.position.copy(landingPos);
      attacker.rotation.y = yaw + (origRotY - yaw) * easeInOutCubic(t2);
      sabrePivot.scale.setScalar(Math.max(0.001, 1 - t2 * 2.0));

      if (t2 >= 1) {
        attacker.remove(sabrePivot);
        victim.remove(qSword);
        this._disposeGroup(sabrePivot);
        this._disposeGroup(qSword);
        return true;
      }
      return false;
    });
  }

  /**
   * DUEL 7: KING × QUEEN — Shield-Wall Execution
   * The Queen lunges with her royal blade; the King blocks squarely with a gilded
   * kite shield (sparks erupt!), bashes her back, and finishes with a Sovereign Claymore cleave!
   */
  async _duelKingVsQueen({ attacker, victim, attackerColor, victimColor, startPos, victimPos, landingPos, origRotY }) {
    const dir = new THREE.Vector3().subVectors(victimPos, startPos);
    const yaw = Math.atan2(dir.x, dir.z);
    const flatDir = dir.clone().setY(0).normalize();
    const guardPos = startPos.clone().lerp(victimPos, 0.45);

    const kShield = createShield({ accentHex: attackerColor === 'w' ? '#1f4e8c' : '#8f1d28', scale: 1.15 });
    kShield.position.set(-0.34, 0.76, 0.3);
    const kClaymorePivot = new THREE.Group();
    kClaymorePivot.position.set(0.36, 0.92, 0.14);
    kClaymorePivot.add(createSword({ length: 1.58, width: 0.12, guardWidth: 0.48, goldHilt: true }));
    attacker.add(kShield, kClaymorePivot);

    const qSword = createSword({ length: 1.32, width: 0.088, guardWidth: 0.36, goldHilt: true });
    qSword.position.set(0.28, 0.88, 0.18);
    victim.add(qSword);

    soundEngine.playKingCapture('windup');
    let blocked = false;
    let executed = false;

    await this._runTask((elapsed) => {
      // Phase 1: Queen lunges & strikes King's raised kite shield! (0..0.52s)
      if (elapsed < 0.52) {
        const t = easeInOutCubic(elapsed / 0.52);
        attacker.rotation.y = yaw;
        victim.rotation.y = yaw + Math.PI;
        attacker.position.lerpVectors(startPos, guardPos, t);
        victim.position.lerpVectors(victimPos, guardPos.clone().addScaledVector(flatDir, 0.75), t);
        qSword.rotation.x = 1.2 * t;
        kClaymorePivot.rotation.x = -0.65 * t;
        return false;
      }

      if (!blocked) {
        blocked = true;
        soundEngine.playShieldBash();
        this.board.addScreenShake(0.32);
        const blockPt = guardPos.clone().addScaledVector(flatDir, 0.4).add(new THREE.Vector3(0, 0.8, 0));
        this._spawnSparks(blockPt, 30, '#ffe082');
        this._spawnFlashLight(blockPt, '#ffd470', 22, 0.25);
      }

      // Phase 2: Queen recoils back; King brings Claymore crashing down! (0.52..0.98s)
      if (elapsed < 0.98) {
        const t = clamp01((elapsed - 0.52) / 0.46);
        victim.position.lerpVectors(guardPos.clone().addScaledVector(flatDir, 0.75), victimPos, easeOutCubic(t));
        victim.rotation.x = -0.25 * Math.sin(t * Math.PI);
        kClaymorePivot.rotation.x = -0.65 + easeInCubic(t) * 2.3;
        return false;
      }

      if (!executed) {
        executed = true;
        soundEngine.playKingCapture('impact');
        this.board.addScreenShake(0.68);
        this._spawnFlashLight(victimPos, '#ffd573', 28, 0.4);
        this._spawnSteelSlash(victimPos, 0.2, yaw, -0.35, '#ffe7a3', 0.34);
        this._spawnSparks(victimPos.clone().add(new THREE.Vector3(0, 0.85, 0)), 36, '#ffd670');
        this._spawnCrimsonBurst(victimPos.clone().add(new THREE.Vector3(0, 0.85, 0)), 22);
        this._spawnDust(victimPos, 16);
        this._beheadVictim(victim, flatDir);
      }

      // Phase 3: Topple Queen & King claims square (0.98..1.68s)
      const t3 = clamp01((elapsed - 0.98) / 0.7);
      victim.rotation.z = easeInCubic(clamp01(t3 * 2.0)) * (Math.PI * 0.48);
      victim.scale.setScalar(Math.max(0.01, 1 - Math.max(0, (t3 - 0.55) / 0.45)));
      const e3 = easeInOutCubic(t3);
      attacker.position.lerpVectors(guardPos, landingPos, e3);
      attacker.rotation.y = yaw + (origRotY - yaw) * e3;
      kShield.scale.setScalar(Math.max(0.001, 1 - t3 * 1.9));
      kClaymorePivot.scale.setScalar(Math.max(0.001, 1 - t3 * 1.9));

      if (t3 >= 1) {
        attacker.remove(kShield, kClaymorePivot);
        victim.remove(qSword);
        this._disposeGroup(kShield);
        this._disposeGroup(kClaymorePivot);
        this._disposeGroup(qSword);
        return true;
      }
      return false;
    });
  }

  /**
   * DUEL 8: BISHOP × ROOK — Greek Fire Breach
   * Against the armored stone tower, the Bishop hurls a burning clay Greek Fire flask
   * that cracks the Rook's masonry in roaring embers, then smashes through with his war mace!
   */
  async _duelBishopFireRook({ attacker, victim, victimColor, startPos, victimPos, landingPos, origRotY }) {
    const dir = new THREE.Vector3().subVectors(victimPos, startPos);
    const yaw = Math.atan2(dir.x, dir.z);
    const flatDir = dir.clone().setY(0).normalize();
    const throwPos = startPos.clone().lerp(victimPos, 0.35);

    const flask = createFireFlask();
    flask.visible = false;
    this.board.fxGroup.add(flask);

    const macePivot = new THREE.Group();
    macePivot.position.set(0.32, 0.85, 0.12);
    macePivot.add(createWarMace());
    macePivot.scale.setScalar(0.01);
    attacker.add(macePivot);

    soundEngine.playBishopCapture('windup');
    let thrown = false;
    let flaskBurst = false;
    let smashed = false;

    const flaskOrigin = throwPos.clone().add(new THREE.Vector3(0, 1.15, 0));
    const flaskTarget = victimPos.clone().add(new THREE.Vector3(0, 0.65, 0));

    await this._runTask((elapsed, dt) => {
      // Phase 1: Bishop glides forward & hurls burning Greek Fire flask (0..0.72s)
      if (elapsed < 0.72) {
        const t = clamp01(elapsed / 0.72);
        attacker.rotation.y = yaw;
        attacker.position.lerpVectors(startPos, throwPos, easeOutCubic(clamp01(t * 2)));
        if (t > 0.25) {
          if (!thrown) {
            thrown = true;
            flask.visible = true;
          }
          const ft = (t - 0.25) / 0.75;
          flask.position.lerpVectors(flaskOrigin, flaskTarget, ft);
          flask.position.y += Math.sin(ft * Math.PI) * 1.9;
          flask.rotation.x += dt * 10;
        }
        return false;
      }

      if (!flaskBurst) {
        flaskBurst = true;
        flask.visible = false;
        soundEngine.playRookCapture('impact');
        this.board.addScreenShake(0.4);
        this._spawnFlashLight(victimPos, '#ff6e24', 36, 0.5);
        this._spawnSparks(flaskTarget, 38, '#ff7b29');
        this._spawnDust(victimPos, 14, '#7a7268');
      }

      // Phase 2: Bishop rushes into the burning breach & smashes the cracked Rook! (0.72..1.32s)
      if (elapsed < 1.32) {
        const t = clamp01((elapsed - 0.72) / 0.6);
        const strikePos = victimPos.clone().addScaledVector(flatDir, -0.88);
        attacker.position.lerpVectors(throwPos, strikePos, easeInOutCubic(t));
        macePivot.scale.setScalar(easeOutCubic(clamp01(t * 2.2)));
        if (t < 0.6) {
          macePivot.rotation.x = -0.9 * (t / 0.6);
        } else {
          macePivot.rotation.x = -0.9 + easeInCubic((t - 0.6) / 0.4) * 2.5;
        }
        victim.position.x = victimPos.x + Math.sin(elapsed * 48) * 0.04;
        return false;
      }

      if (!smashed) {
        smashed = true;
        soundEngine.playBishopCapture('impact');
        this.board.addScreenShake(0.62);
        this._spawnFlashLight(victimPos, '#ff9838', 36, 0.45);
        this._spawnShockwaveRing(victimPos, '#f07c38', 3.0, 0.55, 0.06);
        this._spawnSparks(victimPos.clone().add(new THREE.Vector3(0, 0.5, 0)), 38, '#ffae42');
        this._spawnDust(victimPos, 18);
        this._spawnDebris(victimPos, victimColor, 28, flatDir, { speed: 5.2, upSpeed: 6.0, chunkScale: 1.1 });
        victim.visible = false;
      }

      // Phase 3: Step onto conquered square (1.32..1.80s)
      const t3 = clamp01((elapsed - 1.32) / 0.48);
      const strikePos = victimPos.clone().addScaledVector(flatDir, -0.88);
      attacker.position.lerpVectors(strikePos, landingPos, easeInOutCubic(t3));
      attacker.rotation.y = yaw + (origRotY - yaw) * easeInOutCubic(t3);
      macePivot.scale.setScalar(Math.max(0.001, 1 - t3 * 2.0));

      if (t3 >= 1) {
        attacker.remove(macePivot);
        this.board.fxGroup.remove(flask);
        this._disposeGroup(macePivot);
        this._disposeGroup(flask);
        return true;
      }
      return false;
    });
  }
}
