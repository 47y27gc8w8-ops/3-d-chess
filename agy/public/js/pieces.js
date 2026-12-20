/**
 * Procedural Sculpted 3D Chess Piece Factory (Three.js)
 * Builds distinct, museum-grade Staunton-inspired pieces with metallic royal accents.
 */

import * as THREE from 'three';

const SEGMENTS = 28;

function createLatheFromPoints(points, segments = SEGMENTS) {
  const vecs = points.map(([r, y]) => new THREE.Vector2(r, y));
  const geo = new THREE.LatheGeometry(vecs, segments);
  geo.computeVertexNormals();
  return geo;
}

export function createPieceMaterials() {
  const whiteBody = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#f4ecdc'),
    roughness: 0.22,
    metalness: 0.06,
    clearcoat: 0.55,
    clearcoatRoughness: 0.18,
  });

  const whiteAccent = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#e0b956'),
    roughness: 0.26,
    metalness: 0.88,
  });

  const blackBody = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#222630'),
    roughness: 0.2,
    metalness: 0.18,
    clearcoat: 0.65,
    clearcoatRoughness: 0.15,
  });

  const blackAccent = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#d27948'),
    roughness: 0.28,
    metalness: 0.86,
  });

  const feltWhite = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#1d4b3a'),
    roughness: 0.95,
    metalness: 0.0,
  });

  const feltBlack = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#5a1d26'),
    roughness: 0.95,
    metalness: 0.0,
  });

  return {
    w: { body: whiteBody, accent: whiteAccent, felt: feltWhite },
    b: { body: blackBody, accent: blackAccent, felt: feltBlack },
  };
}

// Shared geometries cached for crisp performance
const geoCache = {};

function getPawnGeometries() {
  if (geoCache.p) return geoCache.p;
  const body = createLatheFromPoints([
    [0.0, 0.0],
    [0.34, 0.0],
    [0.35, 0.06],
    [0.32, 0.11],
    [0.24, 0.18],
    [0.19, 0.26],
    [0.14, 0.48],
    [0.12, 0.62],
    [0.18, 0.67],
    [0.14, 0.72],
    [0.10, 0.75],
    [0.0, 0.76],
  ]);
  const head = new THREE.SphereGeometry(0.175, 22, 18);
  const collar = new THREE.TorusGeometry(0.165, 0.025, 10, 24);
  const baseRing = new THREE.TorusGeometry(0.325, 0.018, 10, 28);
  geoCache.p = { body, head, collar, baseRing };
  return geoCache.p;
}

function getRookGeometries() {
  if (geoCache.r) return geoCache.r;
  const body = createLatheFromPoints([
    [0.0, 0.0],
    [0.37, 0.0],
    [0.38, 0.07],
    [0.34, 0.13],
    [0.26, 0.21],
    [0.22, 0.34],
    [0.19, 0.78],
    [0.25, 0.85],
    [0.29, 0.90],
    [0.29, 1.02],
    [0.20, 1.02],
    [0.20, 0.94],
    [0.0, 0.94],
  ]);
  const merlon = new THREE.BoxGeometry(0.11, 0.13, 0.09);
  const collar = new THREE.TorusGeometry(0.24, 0.024, 10, 26);
  const baseRing = new THREE.TorusGeometry(0.355, 0.02, 10, 28);
  geoCache.r = { body, merlon, collar, baseRing };
  return geoCache.r;
}

function getKnightGeometries() {
  if (geoCache.n) return geoCache.n;
  const pedestal = createLatheFromPoints([
    [0.0, 0.0],
    [0.37, 0.0],
    [0.38, 0.07],
    [0.34, 0.13],
    [0.25, 0.22],
    [0.22, 0.30],
    [0.25, 0.36],
    [0.20, 0.42],
    [0.0, 0.42],
  ]);

  // Sculpted extruded warhorse silhouette (oriented facing +Z after rotation)
  const shape = new THREE.Shape();
  shape.moveTo(-0.18, 0.38);
  shape.bezierCurveTo(-0.22, 0.56, -0.20, 0.80, -0.10, 1.02);
  // Crest & ear
  shape.lineTo(-0.04, 1.18);
  shape.lineTo(0.03, 1.08);
  shape.lineTo(0.10, 1.16);
  // Forehead & snout
  shape.bezierCurveTo(0.18, 1.05, 0.27, 0.92, 0.31, 0.79);
  shape.bezierCurveTo(0.32, 0.72, 0.26, 0.69, 0.20, 0.71);
  // Jaw & throat
  shape.lineTo(0.12, 0.76);
  shape.bezierCurveTo(0.14, 0.64, 0.19, 0.52, 0.17, 0.38);
  shape.closePath();

  const horseHead = new THREE.ExtrudeGeometry(shape, {
    depth: 0.22,
    bevelEnabled: true,
    bevelSegments: 4,
    steps: 1,
    bevelSize: 0.045,
    bevelThickness: 0.045,
  });
  horseHead.translate(0, 0, -0.11);
  // Rotate so the snout (+X in shape) faces +Z (towards enemy)
  horseHead.rotateY(-Math.PI / 2);
  horseHead.computeVertexNormals();

  // Flowing golden mane ridge
  const mane = new THREE.BoxGeometry(0.06, 0.44, 0.11);
  const collar = new THREE.TorusGeometry(0.23, 0.025, 10, 24);
  const baseRing = new THREE.TorusGeometry(0.355, 0.02, 10, 28);
  const eye = new THREE.SphereGeometry(0.026, 10, 10);

  geoCache.n = { pedestal, horseHead, mane, collar, baseRing, eye };
  return geoCache.n;
}

function getBishopGeometries() {
  if (geoCache.b) return geoCache.b;
  const body = createLatheFromPoints([
    [0.0, 0.0],
    [0.37, 0.0],
    [0.38, 0.07],
    [0.33, 0.14],
    [0.24, 0.23],
    [0.17, 0.42],
    [0.14, 0.74],
    [0.21, 0.80],
    [0.15, 0.86],
    [0.22, 0.98],
    [0.21, 1.12],
    [0.14, 1.24],
    [0.06, 1.32],
    [0.0, 1.34],
  ]);
  const finial = new THREE.SphereGeometry(0.068, 16, 14);
  const collar = new THREE.TorusGeometry(0.19, 0.024, 10, 24);
  const miterBand = new THREE.TorusGeometry(0.185, 0.02, 10, 24);
  const baseRing = new THREE.TorusGeometry(0.355, 0.02, 10, 28);
  geoCache.b = { body, finial, collar, miterBand, baseRing };
  return geoCache.b;
}

function getQueenGeometries() {
  if (geoCache.q) return geoCache.q;
  const body = createLatheFromPoints([
    [0.0, 0.0],
    [0.40, 0.0],
    [0.41, 0.08],
    [0.36, 0.15],
    [0.27, 0.24],
    [0.19, 0.46],
    [0.15, 0.86],
    [0.24, 0.93],
    [0.18, 0.99],
    [0.25, 1.14],
    [0.28, 1.26],
    [0.21, 1.32],
    [0.14, 1.36],
    [0.0, 1.38],
  ]);
  const crownOrb = new THREE.SphereGeometry(0.095, 18, 16);
  const pearl = new THREE.SphereGeometry(0.036, 10, 10);
  const spike = new THREE.ConeGeometry(0.045, 0.15, 6);
  const collar = new THREE.TorusGeometry(0.22, 0.026, 10, 26);
  const crownRing = new THREE.TorusGeometry(0.255, 0.022, 10, 26);
  const baseRing = new THREE.TorusGeometry(0.385, 0.022, 10, 28);
  geoCache.q = { body, crownOrb, pearl, spike, collar, crownRing, baseRing };
  return geoCache.q;
}

function getKingGeometries() {
  if (geoCache.k) return geoCache.k;
  const body = createLatheFromPoints([
    [0.0, 0.0],
    [0.42, 0.0],
    [0.43, 0.08],
    [0.38, 0.16],
    [0.28, 0.26],
    [0.21, 0.50],
    [0.17, 0.94],
    [0.27, 1.02],
    [0.20, 1.09],
    [0.27, 1.24],
    [0.30, 1.38],
    [0.23, 1.44],
    [0.12, 1.48],
    [0.0, 1.50],
  ]);
  const crossVert = new THREE.BoxGeometry(0.075, 0.28, 0.075);
  const crossHoriz = new THREE.BoxGeometry(0.22, 0.072, 0.075);
  const collar = new THREE.TorusGeometry(0.24, 0.028, 10, 28);
  const crownRing = new THREE.TorusGeometry(0.275, 0.026, 10, 28);
  const baseRing = new THREE.TorusGeometry(0.405, 0.024, 10, 28);
  geoCache.k = { body, crossVert, crossHoriz, collar, crownRing, baseRing };
  return geoCache.k;
}

/**
 * Create a complete Three.js Group for any chess piece.
 * @param {'p'|'r'|'n'|'b'|'q'|'k'} type
 * @param {'w'|'b'} color
 * @param {object} materials
 */
export function buildPieceMesh(type, color, materials) {
  const mat = materials[color];
  const group = new THREE.Group();
  group.userData = {
    isPiece: true,
    pieceType: type,
    color,
    square: null,
  };

  // Subtle felt base
  const feltRadius = type === 'k' ? 0.4 : type === 'q' ? 0.38 : type === 'p' ? 0.32 : 0.35;
  const felt = new THREE.Mesh(new THREE.CylinderGeometry(feltRadius, feltRadius, 0.02, 24), mat.felt);
  felt.position.y = 0.01;
  group.add(felt);

  if (type === 'p') {
    const g = getPawnGeometries();
    const body = new THREE.Mesh(g.body, mat.body);
    body.castShadow = true;
    body.receiveShadow = true;
    group.add(body);

    const head = new THREE.Mesh(g.head, mat.body);
    head.position.y = 0.88;
    head.castShadow = true;
    group.add(head);

    const collar = new THREE.Mesh(g.collar, mat.accent);
    collar.rotation.x = Math.PI / 2;
    collar.position.y = 0.68;
    group.add(collar);

    const baseRing = new THREE.Mesh(g.baseRing, mat.accent);
    baseRing.rotation.x = Math.PI / 2;
    baseRing.position.y = 0.09;
    group.add(baseRing);
  } else if (type === 'r') {
    const g = getRookGeometries();
    const body = new THREE.Mesh(g.body, mat.body);
    body.castShadow = true;
    body.receiveShadow = true;
    group.add(body);

    // 6 castle battlements
    for (let i = 0; i < 6; i++) {
      const angle = (i / 6) * Math.PI * 2;
      const m = new THREE.Mesh(g.merlon, mat.body);
      m.position.set(Math.cos(angle) * 0.245, 1.07, Math.sin(angle) * 0.245);
      m.rotation.y = -angle;
      m.castShadow = true;
      group.add(m);
    }

    const collar = new THREE.Mesh(g.collar, mat.accent);
    collar.rotation.x = Math.PI / 2;
    collar.position.y = 0.86;
    group.add(collar);

    const baseRing = new THREE.Mesh(g.baseRing, mat.accent);
    baseRing.rotation.x = Math.PI / 2;
    baseRing.position.y = 0.1;
    group.add(baseRing);
  } else if (type === 'n') {
    const g = getKnightGeometries();
    const ped = new THREE.Mesh(g.pedestal, mat.body);
    ped.castShadow = true;
    ped.receiveShadow = true;
    group.add(ped);

    const head = new THREE.Mesh(g.horseHead, mat.body);
    head.castShadow = true;
    head.receiveShadow = true;
    group.add(head);

    // Metallic mane accent & glowing eyes
    const mane = new THREE.Mesh(g.mane, mat.accent);
    mane.position.set(0, 0.80, -0.17);
    mane.rotation.x = 0.22;
    group.add(mane);

    const eyeL = new THREE.Mesh(g.eye, mat.accent);
    eyeL.position.set(0.135, 0.94, 0.08);
    group.add(eyeL);
    const eyeR = new THREE.Mesh(g.eye, mat.accent);
    eyeR.position.set(-0.135, 0.94, 0.08);
    group.add(eyeR);

    const collar = new THREE.Mesh(g.collar, mat.accent);
    collar.rotation.x = Math.PI / 2;
    collar.position.y = 0.37;
    group.add(collar);

    const baseRing = new THREE.Mesh(g.baseRing, mat.accent);
    baseRing.rotation.x = Math.PI / 2;
    baseRing.position.y = 0.1;
    group.add(baseRing);

    // White knights face -Z (toward rank 8), Black knights face +Z (toward rank 1)
    if (color === 'w') {
      group.rotation.y = Math.PI;
    }
  } else if (type === 'b') {
    const g = getBishopGeometries();
    const body = new THREE.Mesh(g.body, mat.body);
    body.castShadow = true;
    body.receiveShadow = true;
    group.add(body);

    const finial = new THREE.Mesh(g.finial, mat.accent);
    finial.position.y = 1.38;
    finial.castShadow = true;
    group.add(finial);

    const collar = new THREE.Mesh(g.collar, mat.accent);
    collar.rotation.x = Math.PI / 2;
    collar.position.y = 0.81;
    group.add(collar);

    const miterBand = new THREE.Mesh(g.miterBand, mat.accent);
    miterBand.rotation.x = Math.PI / 2 + 0.35;
    miterBand.position.y = 1.07;
    group.add(miterBand);

    const baseRing = new THREE.Mesh(g.baseRing, mat.accent);
    baseRing.rotation.x = Math.PI / 2;
    baseRing.position.y = 0.1;
    group.add(baseRing);
  } else if (type === 'q') {
    const g = getQueenGeometries();
    const body = new THREE.Mesh(g.body, mat.body);
    body.castShadow = true;
    body.receiveShadow = true;
    group.add(body);

    const orb = new THREE.Mesh(g.crownOrb, mat.accent);
    orb.position.y = 1.46;
    orb.castShadow = true;
    group.add(orb);

    // 8 royal crown spikes + pearls
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const sp = new THREE.Mesh(g.spike, mat.accent);
      sp.position.set(Math.cos(a) * 0.23, 1.34, Math.sin(a) * 0.23);
      sp.rotation.z = -Math.cos(a) * 0.22;
      sp.rotation.x = Math.sin(a) * 0.22;
      group.add(sp);

      const p = new THREE.Mesh(g.pearl, mat.body);
      p.position.set(Math.cos(a) * 0.25, 1.42, Math.sin(a) * 0.25);
      group.add(p);
    }

    const collar = new THREE.Mesh(g.collar, mat.accent);
    collar.rotation.x = Math.PI / 2;
    collar.position.y = 0.94;
    group.add(collar);

    const crownRing = new THREE.Mesh(g.crownRing, mat.accent);
    crownRing.rotation.x = Math.PI / 2;
    crownRing.position.y = 1.25;
    group.add(crownRing);

    const baseRing = new THREE.Mesh(g.baseRing, mat.accent);
    baseRing.rotation.x = Math.PI / 2;
    baseRing.position.y = 0.11;
    group.add(baseRing);
  } else if (type === 'k') {
    const g = getKingGeometries();
    const body = new THREE.Mesh(g.body, mat.body);
    body.castShadow = true;
    body.receiveShadow = true;
    group.add(body);

    const cv = new THREE.Mesh(g.crossVert, mat.accent);
    cv.position.y = 1.63;
    cv.castShadow = true;
    group.add(cv);

    const ch = new THREE.Mesh(g.crossHoriz, mat.accent);
    ch.position.y = 1.67;
    ch.castShadow = true;
    group.add(ch);

    const collar = new THREE.Mesh(g.collar, mat.accent);
    collar.rotation.x = Math.PI / 2;
    collar.position.y = 1.03;
    group.add(collar);

    const crownRing = new THREE.Mesh(g.crownRing, mat.accent);
    crownRing.rotation.x = Math.PI / 2;
    crownRing.position.y = 1.37;
    group.add(crownRing);

    const baseRing = new THREE.Mesh(g.baseRing, mat.accent);
    baseRing.rotation.x = Math.PI / 2;
    baseRing.position.y = 0.11;
    group.add(baseRing);
  }

  // Mark every child mesh with parent reference for easy raycasting
  group.traverse((child) => {
    if (child.isMesh) {
      child.userData.pieceRoot = group;
    }
  });

  return group;
}

export const PIECE_HEIGHTS = {
  p: 1.05,
  r: 1.15,
  n: 1.2,
  b: 1.45,
  q: 1.55,
  k: 1.78,
};
