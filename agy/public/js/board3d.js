/**
 * 3D Royal Chess Arena — Scene, Marbled Board, Lighting, Coordinates, Highlights & Camera
 */

import * as THREE from 'three';
import { OrbitControls } from '../vendor/OrbitControls.js';
import { buildPieceMesh, createPieceMaterials } from './pieces.js';

export const SQUARE_SIZE = 1.25;
export const BOARD_Y = 0.0;

/**
 * Convert algebraic square (e.g. 'e4') to 3D world coordinates.
 * File a..h -> X from -3.5..+3.5 * SQUARE_SIZE
 * Rank 1..8 -> Z from +3.5..-3.5 * SQUARE_SIZE (White on +Z, Black on -Z)
 */
export function squareToWorld(sq) {
  const file = sq.charCodeAt(0) - 97; // 0..7
  const rank = parseInt(sq[1], 10) - 1; // 0..7
  const x = (file - 3.5) * SQUARE_SIZE;
  const z = (3.5 - rank) * SQUARE_SIZE;
  return new THREE.Vector3(x, BOARD_Y, z);
}

/** Generate subtle procedural marble texture on an offscreen canvas */
function createMarbleTexture(baseHex, veinHex, accentHex, seed = 1) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);

  // Deterministic pseudo-random helper
  let s = seed * 1337;
  const rand = () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };

  // Soft cloudy patches
  for (let i = 0; i < 18; i++) {
    const gx = rand() * 256;
    const gy = rand() * 256;
    const gr = 30 + rand() * 90;
    const grad = ctx.createRadialGradient(gx, gy, 2, gx, gy, gr);
    grad.addColorStop(0, accentHex);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);
  }

  // Delicate marble veins
  ctx.strokeStyle = veinHex;
  for (let i = 0; i < 7; i++) {
    ctx.lineWidth = 0.6 + rand() * 1.6;
    ctx.beginPath();
    let x = rand() * 256;
    let y = 0;
    ctx.moveTo(x, y);
    for (let step = 0; step < 12; step++) {
      x += (rand() - 0.45) * 34;
      y += 24;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

/** Create engraved coordinate label texture */
function createCoordLabel(text) {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 128, 128);
  ctx.fillStyle = '#e2c275';
  ctx.font = '700 66px "Cinzel", Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 64, 66);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class ChessBoard3D {
  constructor(container) {
    this.container = container;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#090b12');
    this.scene.fog = new THREE.FogExp2('#090b12', 0.022);

    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;

    this.camera = new THREE.PerspectiveCamera(42, w / h, 0.1, 140);
    this.camera.position.set(0, 10.6, 11.4);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    container.appendChild(this.renderer.domElement);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.07;
    this.controls.minDistance = 6.2;
    this.controls.maxDistance = 24;
    this.controls.maxPolarAngle = Math.PI * 0.47;
    this.controls.minPolarAngle = 0.14;
    this.controls.target.set(0, 0.35, 0);

    // Camera transition + screen shake state
    this.camTransition = null;
    this.shakeIntensity = 0;
    this.shakeDecay = 2.6;
    this._savedCamera = null;
    this._cinematicLock = false;

    this.materials = createPieceMaterials();
    this.pieceGroup = new THREE.Group();
    this.scene.add(this.pieceGroup);

    this.fxGroup = new THREE.Group();
    this.scene.add(this.fxGroup);

    this.highlightGroup = new THREE.Group();
    this.scene.add(this.highlightGroup);

    this.pieceMap = new Map(); // square -> THREE.Group
    this.squareMeshes = new Map(); // square -> Mesh
    this.squareClickTargets = [];
    this.pulsingMarkers = [];

    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2();

    this._setupLighting();
    this._setupEnvironment();
    this._buildBoard();
    this._setupResize();

    this.clock = new THREE.Clock();
    this._updateCallbacks = [];
    this._animateLoop();
  }

  onUpdate(cb) {
    this._updateCallbacks.push(cb);
  }

  _setupLighting() {
    const hemi = new THREE.HemisphereLight('#b8c7ff', '#1e1624', 0.65);
    this.scene.add(hemi);

    // Primary overhead studio key light
    const key = new THREE.SpotLight('#fff3dc', 95, 45, Math.PI * 0.32, 0.45, 1.45);
    key.position.set(6.5, 15.5, 7.5);
    key.castShadow = true;
    key.shadow.mapSize.width = 2048;
    key.shadow.mapSize.height = 2048;
    key.shadow.bias = -0.0005;
    key.shadow.radius = 3;
    this.scene.add(key);

    // Cool azure rim light to outline dark obsidian pieces cleanly
    const rim = new THREE.DirectionalLight('#7ea8ff', 1.15);
    rim.position.set(-10, 9, -11);
    this.scene.add(rim);

    // Warm golden side fill light
    const fill = new THREE.PointLight('#ffbf6b', 18, 28, 1.5);
    fill.position.set(10, 5, -6);
    this.scene.add(fill);

    // Subtle under-glow around the board
    const under = new THREE.PointLight('#4d6cff', 10, 22, 1.6);
    under.position.set(0, -2.5, 0);
    this.scene.add(under);
  }

  _setupEnvironment() {
    // Reflective dark chamber pedestal floor far below
    const floor = new THREE.Mesh(
      new THREE.CylinderGeometry(24, 24, 0.5, 64),
      new THREE.MeshStandardMaterial({
        color: '#0c0f18',
        roughness: 0.45,
        metalness: 0.35,
      })
    );
    floor.position.y = -1.25;
    floor.receiveShadow = true;
    this.scene.add(floor);

    // Subtle decorative gold floor ring
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(8.1, 8.22, 64),
      new THREE.MeshBasicMaterial({ color: '#c8a34b', side: THREE.DoubleSide, transparent: true, opacity: 0.25 })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = -0.99;
    this.scene.add(ring);

    // Floating golden ambient motes
    const moteCount = 120;
    const positions = new Float32Array(moteCount * 3);
    for (let i = 0; i < moteCount; i++) {
      const r = 7 + Math.random() * 14;
      const theta = Math.random() * Math.PI * 2;
      positions[i * 3] = Math.cos(theta) * r;
      positions[i * 3 + 1] = Math.random() * 10 - 0.5;
      positions[i * 3 + 2] = Math.sin(theta) * r;
    }
    const moteGeo = new THREE.BufferGeometry();
    moteGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const moteMat = new THREE.PointsMaterial({
      color: '#f5d483',
      size: 0.08,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.ambientMotes = new THREE.Points(moteGeo, moteMat);
    this.scene.add(this.ambientMotes);
  }

  _buildBoard() {
    const boardSpan = SQUARE_SIZE * 8;
    const frameSpan = boardSpan + 1.35;

    // Sculpted walnut & obsidian pedestal base
    const baseOuter = new THREE.Mesh(
      new THREE.BoxGeometry(frameSpan + 0.35, 0.46, frameSpan + 0.35),
      new THREE.MeshStandardMaterial({ color: '#1b1412', roughness: 0.38, metalness: 0.22 })
    );
    baseOuter.position.y = -0.58;
    baseOuter.receiveShadow = true;
    this.scene.add(baseOuter);

    const frameTop = new THREE.Mesh(
      new THREE.BoxGeometry(frameSpan, 0.34, frameSpan),
      new THREE.MeshStandardMaterial({ color: '#2b1e16', roughness: 0.32, metalness: 0.18 })
    );
    frameTop.position.y = -0.22;
    frameTop.receiveShadow = true;
    this.scene.add(frameTop);

    // Brushed gold inlay trim around playing surface
    const trimMat = new THREE.MeshStandardMaterial({
      color: '#d9b45a',
      roughness: 0.26,
      metalness: 0.88,
    });
    const trimThick = 0.07;
    const trimSpan = boardSpan + trimThick * 2;
    const trimBars = [
      [trimSpan, 0.06, trimThick, 0, -0.02, boardSpan / 2 + trimThick / 2],
      [trimSpan, 0.06, trimThick, 0, -0.02, -(boardSpan / 2 + trimThick / 2)],
      [trimThick, 0.06, boardSpan, boardSpan / 2 + trimThick / 2, -0.02, 0],
      [trimThick, 0.06, boardSpan, -(boardSpan / 2 + trimThick / 2), -0.02, 0],
    ];
    for (const [w, h, d, x, y, z] of trimBars) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), trimMat);
      bar.position.set(x, y, z);
      this.scene.add(bar);
    }

    // Marble textures for light and dark squares
    const lightTex = createMarbleTexture('#e9dec9', 'rgba(182,165,140,0.35)', 'rgba(255,250,240,0.35)', 11);
    const darkTex = createMarbleTexture('#293640', 'rgba(148,180,196,0.18)', 'rgba(14,20,28,0.45)', 29);

    const lightMat = new THREE.MeshPhysicalMaterial({
      map: lightTex,
      roughness: 0.24,
      metalness: 0.05,
      clearcoat: 0.45,
      clearcoatRoughness: 0.22,
    });
    const darkMat = new THREE.MeshPhysicalMaterial({
      map: darkTex,
      roughness: 0.22,
      metalness: 0.1,
      clearcoat: 0.55,
      clearcoatRoughness: 0.18,
    });

    const tileGeo = new THREE.BoxGeometry(SQUARE_SIZE - 0.014, 0.14, SQUARE_SIZE - 0.014);

    for (let rank = 0; rank < 8; rank++) {
      for (let file = 0; file < 8; file++) {
        const sq = String.fromCharCode(97 + file) + (rank + 1);
        const isLight = (file + rank) % 2 === 1;
        const tile = new THREE.Mesh(tileGeo, isLight ? lightMat : darkMat);
        const pos = squareToWorld(sq);
        tile.position.set(pos.x, -0.07, pos.z);
        tile.receiveShadow = true;
        tile.userData = { isSquare: true, square: sq };
        this.scene.add(tile);
        this.squareMeshes.set(sq, tile);
        this.squareClickTargets.push(tile);
      }
    }

    // Coordinates engraved along all four borders
    const files = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
    const labelGeo = new THREE.PlaneGeometry(0.42, 0.42);
    const edgeOffset = boardSpan / 2 + 0.38;

    for (let i = 0; i < 8; i++) {
      const coord = (i - 3.5) * SQUARE_SIZE;

      // File labels (White side & Black side)
      const fTex = createCoordLabel(files[i]);
      const fMat = new THREE.MeshBasicMaterial({ map: fTex, transparent: true });
      const fSouth = new THREE.Mesh(labelGeo, fMat);
      fSouth.rotation.x = -Math.PI / 2;
      fSouth.position.set(coord, -0.045, edgeOffset);
      this.scene.add(fSouth);

      const fNorth = new THREE.Mesh(labelGeo, fMat);
      fNorth.rotation.x = -Math.PI / 2;
      fNorth.rotation.z = Math.PI;
      fNorth.position.set(coord, -0.045, -edgeOffset);
      this.scene.add(fNorth);

      // Rank labels (West & East)
      const rTex = createCoordLabel(String(i + 1));
      const rMat = new THREE.MeshBasicMaterial({ map: rTex, transparent: true });
      const rZ = (3.5 - i) * SQUARE_SIZE;

      const rWest = new THREE.Mesh(labelGeo, rMat);
      rWest.rotation.x = -Math.PI / 2;
      rWest.position.set(-edgeOffset, -0.045, rZ);
      this.scene.add(rWest);

      const rEast = new THREE.Mesh(labelGeo, rMat);
      rEast.rotation.x = -Math.PI / 2;
      rEast.rotation.z = Math.PI;
      rEast.position.set(edgeOffset, -0.045, rZ);
      this.scene.add(rEast);
    }
  }

  /** Sync entire 3D piece layout from chess.js board array */
  syncFromBoard(board2d) {
    // Clear existing
    for (const mesh of this.pieceMap.values()) {
      this.pieceGroup.remove(mesh);
    }
    this.pieceMap.clear();

    for (let r = 0; r < 8; r++) {
      for (let f = 0; f < 8; f++) {
        const cell = board2d[r][f];
        if (!cell) continue;
        const sq = String.fromCharCode(97 + f) + (8 - r);
        const mesh = buildPieceMesh(cell.type, cell.color, this.materials);
        const pos = squareToWorld(sq);
        mesh.position.copy(pos);
        mesh.userData.square = sq;
        this.pieceGroup.add(mesh);
        this.pieceMap.set(sq, mesh);
      }
    }
  }

  spawnPieceAt(type, color, sq) {
    const existing = this.pieceMap.get(sq);
    if (existing) {
      this.pieceGroup.remove(existing);
      this.pieceMap.delete(sq);
    }
    const mesh = buildPieceMesh(type, color, this.materials);
    mesh.position.copy(squareToWorld(sq));
    mesh.userData.square = sq;
    this.pieceGroup.add(mesh);
    this.pieceMap.set(sq, mesh);
    return mesh;
  }

  removePieceAt(sq) {
    const m = this.pieceMap.get(sq);
    if (m) {
      this.pieceGroup.remove(m);
      this.pieceMap.delete(sq);
    }
    return m;
  }

  getPiece(sq) {
    return this.pieceMap.get(sq) || null;
  }

  setPieceSquare(oldSq, newSq) {
    const m = this.pieceMap.get(oldSq);
    if (!m) return;
    this.pieceMap.delete(oldSq);
    m.userData.square = newSq;
    this.pieceMap.set(newSq, m);
  }

  /** Clear and rebuild visual move/selection/check highlights */
  setHighlights({ selected = null, legalMoves = [], lastMove = null, checkSquare = null }) {
    while (this.highlightGroup.children.length > 0) {
      this.highlightGroup.remove(this.highlightGroup.children[0]);
    }
    this.pulsingMarkers = [];

    const addPlate = (sq, color, opacity = 0.35) => {
      const pos = squareToWorld(sq);
      const plate = new THREE.Mesh(
        new THREE.PlaneGeometry(SQUARE_SIZE * 0.94, SQUARE_SIZE * 0.94),
        new THREE.MeshBasicMaterial({
          color,
          transparent: true,
          opacity,
          depthWrite: false,
        })
      );
      plate.rotation.x = -Math.PI / 2;
      plate.position.set(pos.x, 0.012, pos.z);
      this.highlightGroup.add(plate);
      return plate;
    };

    if (lastMove) {
      addPlate(lastMove.from, '#e6b84c', 0.24);
      addPlate(lastMove.to, '#f5c851', 0.34);
    }

    if (selected) {
      addPlate(selected, '#49d8ff', 0.44);
      const pos = squareToWorld(selected);
      const selRing = new THREE.Mesh(
        new THREE.RingGeometry(0.46, 0.56, 36),
        new THREE.MeshBasicMaterial({ color: '#6ae4ff', side: THREE.DoubleSide, transparent: true, opacity: 0.9 })
      );
      selRing.rotation.x = -Math.PI / 2;
      selRing.position.set(pos.x, 0.025, pos.z);
      this.highlightGroup.add(selRing);
      this.pulsingMarkers.push({ mesh: selRing, kind: 'ring' });
    }

    if (checkSquare) {
      addPlate(checkSquare, '#ff2a3c', 0.52);
      const pos = squareToWorld(checkSquare);
      const warn = new THREE.Mesh(
        new THREE.RingGeometry(0.48, 0.62, 36),
        new THREE.MeshBasicMaterial({ color: '#ff3b4d', side: THREE.DoubleSide, transparent: true, opacity: 0.95 })
      );
      warn.rotation.x = -Math.PI / 2;
      warn.position.set(pos.x, 0.03, pos.z);
      this.highlightGroup.add(warn);
      this.pulsingMarkers.push({ mesh: warn, kind: 'danger' });
    }

    for (const mv of legalMoves) {
      const pos = squareToWorld(mv.to);
      const isCapture = mv.flags.includes('c') || mv.flags.includes('e');
      const isCastle = mv.flags.includes('k') || mv.flags.includes('q');

      if (isCapture) {
        // Dramatic pulsing crimson targeting reticle
        const ring = new THREE.Mesh(
          new THREE.RingGeometry(0.44, 0.56, 32),
          new THREE.MeshBasicMaterial({ color: '#ff3b4f', side: THREE.DoubleSide, transparent: true, opacity: 0.9 })
        );
        ring.rotation.x = -Math.PI / 2;
        ring.position.set(pos.x, 0.032, pos.z);
        this.highlightGroup.add(ring);
        this.pulsingMarkers.push({ mesh: ring, kind: 'capture' });

        addPlate(mv.to, '#ff263d', 0.25);
      } else if (isCastle) {
        const ring = new THREE.Mesh(
          new THREE.RingGeometry(0.28, 0.44, 28),
          new THREE.MeshBasicMaterial({ color: '#47e8d8', side: THREE.DoubleSide, transparent: true, opacity: 0.9 })
        );
        ring.rotation.x = -Math.PI / 2;
        ring.position.set(pos.x, 0.03, pos.z);
        this.highlightGroup.add(ring);
        this.pulsingMarkers.push({ mesh: ring, kind: 'ring' });
      } else {
        // Glowing emerald orb + subtle halo
        const dot = new THREE.Mesh(
          new THREE.SphereGeometry(0.15, 16, 14),
          new THREE.MeshBasicMaterial({ color: '#39f09f', transparent: true, opacity: 0.88 })
        );
        dot.position.set(pos.x, 0.14, pos.z);
        this.highlightGroup.add(dot);
        this.pulsingMarkers.push({ mesh: dot, kind: 'bob', baseY: 0.14 });
      }
    }
  }

  /** Raycast mouse/touch event to find clicked algebraic square */
  pickSquare(clientX, clientY) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointer, this.camera);

    // Check pieces first (larger vertical hit area), then board squares
    const pieceHits = this.raycaster.intersectObjects(this.pieceGroup.children, true);
    if (pieceHits.length > 0) {
      const root = pieceHits[0].object.userData.pieceRoot;
      if (root && root.userData.square) {
        return root.userData.square;
      }
    }

    const sqHits = this.raycaster.intersectObjects(this.squareClickTargets, false);
    if (sqHits.length > 0) {
      return sqHits[0].object.userData.square;
    }
    return null;
  }

  /** Smoothly animate camera to a new position & lookAt target */
  transitionCamera(toPos, toTarget, duration = 0.75) {
    this.camTransition = {
      fromPos: this.camera.position.clone(),
      toPos: toPos.clone(),
      fromTarget: this.controls.target.clone(),
      toTarget: toTarget.clone(),
      elapsed: 0,
      duration,
    };
  }

  setCameraPreset(preset) {
    const presets = {
      white: { pos: new THREE.Vector3(0, 10.6, 11.4), target: new THREE.Vector3(0, 0.35, 0) },
      black: { pos: new THREE.Vector3(0, 10.6, -11.4), target: new THREE.Vector3(0, 0.35, 0) },
      top: { pos: new THREE.Vector3(0, 15.8, 0.01), target: new THREE.Vector3(0, 0, 0) },
      iso: { pos: new THREE.Vector3(9.4, 9.6, 9.4), target: new THREE.Vector3(0, 0.35, 0) },
    };
    const p = presets[preset] || presets.white;
    this.transitionCamera(p.pos, p.target, 0.85);
  }

  /** Save camera before capture cinematic zoom, and zoom toward clash midpoint */
  beginCinematicFocus(focusPoint, attackerPos, enabled = true) {
    if (!enabled) return;
    this._savedCamera = {
      pos: this.camera.position.clone(),
      target: this.controls.target.clone(),
    };
    this._cinematicLock = true;
    this.controls.enabled = false;

    // Position camera at an exciting low 3/4 action angle viewing the clash
    const dir = new THREE.Vector3().subVectors(this.camera.position, focusPoint);
    dir.y = 0;
    if (dir.lengthSq() < 0.01) dir.set(0, 0, 1);
    dir.normalize();
    // Slight side angle for dramatic depth
    const side = new THREE.Vector3(-dir.z, 0, dir.x);
    const camPos = focusPoint
      .clone()
      .addScaledVector(dir, 5.2)
      .addScaledVector(side, 2.2)
      .add(new THREE.Vector3(0, 4.1, 0));

    // Keep camera neatly framed
    camPos.x = THREE.MathUtils.clamp(camPos.x, -11, 11);
    camPos.z = THREE.MathUtils.clamp(camPos.z, -11, 11);

    const lookAt = focusPoint.clone().add(new THREE.Vector3(0, 0.75, 0));
    this.transitionCamera(camPos, lookAt, 0.42);
  }

  endCinematicFocus(restore = true) {
    this._cinematicLock = false;
    this.controls.enabled = true;
    if (restore && this._savedCamera) {
      this.transitionCamera(this._savedCamera.pos, this._savedCamera.target, 0.58);
    }
    this._savedCamera = null;
  }

  addScreenShake(intensity = 0.25) {
    this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
  }

  _setupResize() {
    const onResize = () => {
      const w = this.container.clientWidth || window.innerWidth;
      const h = this.container.clientHeight || window.innerHeight;
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);
    // Cancel manual transition if user drags camera
    this.controls.addEventListener('start', () => {
      if (!this._cinematicLock) {
        this.camTransition = null;
      }
    });
  }

  _animateLoop() {
    requestAnimationFrame(() => this._animateLoop());
    const dt = Math.min(this.clock.getDelta(), 0.05);
    const elapsed = this.clock.elapsedTime;

    // Gentle ambient motes drift
    if (this.ambientMotes) {
      this.ambientMotes.rotation.y = elapsed * 0.025;
      this.ambientMotes.position.y = Math.sin(elapsed * 0.4) * 0.2;
    }

    // Pulse legal move highlights
    for (const m of this.pulsingMarkers) {
      if (m.kind === 'bob') {
        m.mesh.position.y = m.baseY + Math.sin(elapsed * 4.2) * 0.04;
      } else if (m.kind === 'capture') {
        const s = 1 + Math.sin(elapsed * 6.5) * 0.08;
        m.mesh.scale.set(s, s, 1);
      } else if (m.kind === 'danger') {
        const s = 1 + Math.sin(elapsed * 8.5) * 0.1;
        m.mesh.scale.set(s, s, 1);
      } else if (m.kind === 'ring') {
        const s = 1 + Math.sin(elapsed * 4) * 0.04;
        m.mesh.scale.set(s, s, 1);
      }
    }

    // Smooth camera transition
    if (this.camTransition) {
      const tObj = this.camTransition;
      tObj.elapsed += dt;
      const raw = Math.min(tObj.elapsed / tObj.duration, 1);
      // Cubic ease in-out
      const ease = raw < 0.5 ? 4 * raw * raw * raw : 1 - Math.pow(-2 * raw + 2, 3) / 2;
      this.camera.position.lerpVectors(tObj.fromPos, tObj.toPos, ease);
      this.controls.target.lerpVectors(tObj.fromTarget, tObj.toTarget, ease);
      if (raw >= 1) {
        this.camTransition = null;
      }
    }

    this.controls.update();

    // Screen shake offset applied right before render
    let shakeOffset = null;
    if (this.shakeIntensity > 0.004) {
      shakeOffset = new THREE.Vector3(
        (Math.random() - 0.5) * this.shakeIntensity,
        (Math.random() - 0.5) * this.shakeIntensity * 0.8,
        (Math.random() - 0.5) * this.shakeIntensity
      );
      this.camera.position.add(shakeOffset);
      this.shakeIntensity = Math.max(0, this.shakeIntensity - dt * this.shakeDecay);
    }

    // Run external animation systems (capture VFX, piece motions)
    for (let i = 0; i < this._updateCallbacks.length; i++) {
      this._updateCallbacks[i](dt, elapsed);
    }

    this.renderer.render(this.scene, this.camera);

    // Undo transient shake so OrbitControls doesn't drift
    if (shakeOffset) {
      this.camera.position.sub(shakeOffset);
    }
  }
}
