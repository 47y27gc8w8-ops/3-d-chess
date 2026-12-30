/**
 * Procedural 3D Medieval Armory (Three.js)
 * Builds metallic steel, gilded brass, and seasoned oak weapons & siege props
 * for medieval capture animations and piece-vs-piece duels.
 */

import * as THREE from 'three';

function makeMaterials() {
  return {
    steel: new THREE.MeshStandardMaterial({
      color: '#cfd6df',
      roughness: 0.24,
      metalness: 0.92,
    }),
    darkIron: new THREE.MeshStandardMaterial({
      color: '#3a3f4a',
      roughness: 0.45,
      metalness: 0.82,
    }),
    gold: new THREE.MeshStandardMaterial({
      color: '#dfb755',
      roughness: 0.28,
      metalness: 0.88,
    }),
    wood: new THREE.MeshStandardMaterial({
      color: '#5a3a22',
      roughness: 0.78,
      metalness: 0.05,
    }),
    darkWood: new THREE.MeshStandardMaterial({
      color: '#3a2414',
      roughness: 0.82,
      metalness: 0.06,
    }),
    leather: new THREE.MeshStandardMaterial({
      color: '#3b2016',
      roughness: 0.72,
      metalness: 0.08,
    }),
    crimson: new THREE.MeshStandardMaterial({
      color: '#8f1d28',
      roughness: 0.48,
      metalness: 0.18,
    }),
    stone: new THREE.MeshStandardMaterial({
      color: '#5a5855',
      roughness: 0.88,
      metalness: 0.08,
    }),
    ember: new THREE.MeshStandardMaterial({
      color: '#ff6e24',
      emissive: '#ff4500',
      emissiveIntensity: 1.6,
      roughness: 0.5,
      metalness: 0.1,
    }),
  };
}

/**
 * Medieval Longsword / Broadsword / Claymore
 * Origin is at the grip (hand pivot), blade extends along +Y.
 */
export function createSword({ length = 1.25, width = 0.09, guardWidth = 0.36, goldHilt = true } = {}) {
  const m = makeMaterials();
  const group = new THREE.Group();

  // Leather grip
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.035, 0.26, 10), m.leather);
  grip.position.y = 0;
  group.add(grip);

  // Pommel
  const pommel = new THREE.Mesh(new THREE.OctahedronGeometry(0.055, 1), goldHilt ? m.gold : m.darkIron);
  pommel.position.y = -0.15;
  group.add(pommel);

  // Crossguard
  const guard = new THREE.Mesh(new THREE.BoxGeometry(guardWidth, 0.048, 0.06), goldHilt ? m.gold : m.darkIron);
  guard.position.y = 0.14;
  group.add(guard);

  // Guard end-caps
  const capGeo = new THREE.SphereGeometry(0.034, 8, 8);
  const capL = new THREE.Mesh(capGeo, goldHilt ? m.gold : m.darkIron);
  capL.position.set(-guardWidth / 2, 0.14, 0);
  const capR = new THREE.Mesh(capGeo, goldHilt ? m.gold : m.darkIron);
  capR.position.set(guardWidth / 2, 0.14, 0);
  group.add(capL, capR);

  // Tapered diamond-section steel blade
  const bladeLen = length * 0.82;
  const blade = new THREE.Mesh(new THREE.BoxGeometry(width, bladeLen, 0.022), m.steel);
  blade.position.y = 0.16 + bladeLen / 2;
  blade.castShadow = true;
  group.add(blade);

  // Fuller ridge down center
  const fuller = new THREE.Mesh(new THREE.BoxGeometry(width * 0.28, bladeLen * 0.72, 0.028), m.darkIron);
  fuller.position.y = 0.16 + bladeLen * 0.42;
  group.add(fuller);

  // Sharp blade tip
  const tipLen = length * 0.18;
  const tip = new THREE.Mesh(new THREE.ConeGeometry(width * 0.56, tipLen, 4), m.steel);
  tip.rotation.y = Math.PI / 4;
  tip.scale.set(1, 1, 0.28);
  tip.position.y = 0.16 + bladeLen + tipLen / 2;
  group.add(tip);

  return group;
}

/**
 * Curved Cavalry Sabre
 */
export function createSabre() {
  const m = makeMaterials();
  const group = new THREE.Group();

  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.032, 0.22, 10), m.leather);
  group.add(grip);

  // Knuckle-bow guard
  const bow = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.016, 8, 16, Math.PI), m.gold);
  bow.rotation.z = -Math.PI / 2;
  bow.position.set(0.03, 0.02, 0);
  group.add(bow);

  const guard = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.035, 0.05), m.gold);
  guard.position.y = 0.12;
  group.add(guard);

  // Curved steel blade via 3 angled segments
  const seg1 = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.42, 0.018), m.steel);
  seg1.position.set(0, 0.33, 0);
  const seg2 = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.42, 0.018), m.steel);
  seg2.position.set(-0.04, 0.72, 0);
  seg2.rotation.z = 0.16;
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.24, 4), m.steel);
  tip.position.set(-0.12, 1.02, 0);
  tip.rotation.z = 0.32;
  tip.scale.set(1, 1, 0.3);
  group.add(seg1, seg2, tip);

  return group;
}

/**
 * Medieval Heater / Kite Shield
 * Faces +Z.
 */
export function createShield({ accentHex = '#8f1d28', scale = 1.0 } = {}) {
  const m = makeMaterials();
  const group = new THREE.Group();

  const shape = new THREE.Shape();
  shape.moveTo(-0.28, 0.32);
  shape.lineTo(0.28, 0.32);
  shape.lineTo(0.28, 0.02);
  shape.quadraticCurveTo(0.26, -0.26, 0, -0.42);
  shape.quadraticCurveTo(-0.26, -0.26, -0.28, 0.02);
  shape.closePath();

  const bodyGeo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.045,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: 0.018,
    bevelThickness: 0.015,
  });
  bodyGeo.translate(0, 0, -0.022);

  const faceMat = new THREE.MeshStandardMaterial({
    color: accentHex,
    roughness: 0.42,
    metalness: 0.25,
  });
  const body = new THREE.Mesh(bodyGeo, faceMat);
  body.castShadow = true;
  group.add(body);

  // Iron rim plate (slightly larger backplate)
  const rim = new THREE.Mesh(bodyGeo, m.steel);
  rim.scale.set(1.08, 1.06, 0.72);
  rim.position.z = -0.008;
  group.add(rim);

  // Central gold heraldic cross & boss
  const boss = new THREE.Mesh(new THREE.SphereGeometry(0.075, 12, 10), m.gold);
  boss.scale.set(1, 1, 0.5);
  boss.position.z = 0.04;
  const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.56, 0.02), m.gold);
  crossV.position.set(0, -0.02, 0.036);
  const crossH = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.055, 0.02), m.gold);
  crossH.position.set(0, 0.06, 0.036);
  group.add(boss, crossV, crossH);

  group.scale.setScalar(scale);
  return group;
}

/**
 * Medieval Halberd / Pike (for Pawn)
 * Pivot near mid-lower shaft, extends along +Y.
 */
export function createHalberd() {
  const m = makeMaterials();
  const group = new THREE.Group();

  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.032, 1.85, 10), m.wood);
  shaft.position.y = 0.55;
  shaft.castShadow = true;
  group.add(shaft);

  // Iron collar bands
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.16, 10), m.darkIron);
  band.position.y = 1.38;
  group.add(band);

  // Top spear spike
  const spike = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.42, 4), m.steel);
  spike.position.y = 1.66;
  group.add(spike);

  // Curved axe blade
  const axe = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.28, 0.022), m.steel);
  axe.position.set(0.14, 1.34, 0);
  axe.rotation.z = -0.14;
  group.add(axe);

  // Rear beak hook
  const hook = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.2, 4), m.steel);
  hook.rotation.z = Math.PI / 2 + 0.35;
  hook.position.set(-0.11, 1.38, 0);
  group.add(hook);

  return group;
}

/**
 * Medieval Jousting Lance (for Knight)
 * Extends along +Z (forward charge orientation).
 */
export function createJoustingLance(stripeHex = '#c89e46') {
  const m = makeMaterials();
  const group = new THREE.Group();

  // Tapered tournament lance shaft
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.072, 2.35, 12), m.wood);
  shaft.rotation.x = Math.PI / 2;
  shaft.position.z = 0.85;
  shaft.castShadow = true;
  group.add(shaft);

  // Heraldic painted bands along shaft
  const stripeMat = new THREE.MeshStandardMaterial({ color: stripeHex, roughness: 0.4, metalness: 0.35 });
  for (let i = 0; i < 4; i++) {
    const r = 0.062 - i * 0.009;
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(r, r + 0.003, 0.14, 12), stripeMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.z = 0.25 + i * 0.42;
    group.add(ring);
  }

  // Conical steel vamplate handguard
  const vamplate = new THREE.Mesh(new THREE.ConeGeometry(0.19, 0.24, 16), m.steel);
  vamplate.rotation.x = Math.PI / 2;
  vamplate.position.z = -0.08;
  group.add(vamplate);

  // Steel coronel tip
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.28, 6), m.steel);
  tip.rotation.x = Math.PI / 2;
  tip.position.z = 2.15;
  group.add(tip);

  return group;
}

/**
 * Medieval Flanged War Mace / Morningstar (for Bishop)
 * Pivot at grip, extends along +Y.
 */
export function createWarMace() {
  const m = makeMaterials();
  const group = new THREE.Group();

  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.036, 1.15, 10), m.darkWood);
  handle.position.y = 0.45;
  group.add(handle);

  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.26, 10), m.leather);
  grip.position.y = 0.05;
  group.add(grip);

  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.045, 0.14, 10), m.gold);
  collar.position.y = 0.96;
  group.add(collar);

  // Central iron head sphere
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.14, 14, 12), m.darkIron);
  head.position.y = 1.14;
  head.castShadow = true;
  group.add(head);

  // 6 flanged steel blades around head
  for (let i = 0; i < 6; i++) {
    const angle = (i / 6) * Math.PI * 2;
    const flange = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.28, 0.16), m.steel);
    flange.position.set(Math.cos(angle) * 0.11, 1.14, Math.sin(angle) * 0.11);
    flange.rotation.y = -angle;
    group.add(flange);
  }

  // Crown finial spike
  const topSpike = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.22, 6), m.gold);
  topSpike.position.y = 1.36;
  group.add(topSpike);

  return group;
}

/**
 * Medieval War-Billhook / Crozier Hook (for Bishop vs Knight unhorse duel)
 */
export function createCrozierHook() {
  const m = makeMaterials();
  const group = new THREE.Group();

  const staff = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.035, 1.9, 10), m.wood);
  staff.position.y = 0.72;
  group.add(staff);

  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.14, 10), m.gold);
  collar.position.y = 1.62;
  group.add(collar);

  // Curved steel shepherd's war-hook
  const hookArc = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.036, 8, 18, Math.PI * 1.35), m.gold);
  hookArc.position.set(0.14, 1.78, 0);
  hookArc.rotation.z = -0.3;
  group.add(hookArc);

  // Inner sharpened steel hook barb
  const barb = new THREE.Mesh(new THREE.ConeGeometry(0.042, 0.22, 4), m.steel);
  barb.position.set(0.28, 1.62, 0);
  barb.rotation.z = Math.PI * 0.75;
  group.add(barb);

  return group;
}

/**
 * Medieval Siege Catapult / Mangonel + Flaming Boulder (for Rook)
 */
export function createSiegeCatapult() {
  const m = makeMaterials();
  const group = new THREE.Group();

  // Heavy timber frame
  const baseL = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.12, 0.92), m.darkWood);
  baseL.position.set(-0.34, 0.06, 0);
  const baseR = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.12, 0.92), m.darkWood);
  baseR.position.set(0.34, 0.06, 0);
  const crossF = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.12, 0.12), m.darkWood);
  crossF.position.set(0, 0.08, 0.36);
  const crossB = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.12, 0.12), m.darkWood);
  crossB.position.set(0, 0.08, -0.36);
  group.add(baseL, baseR, crossF, crossB);

  // Upright crossbar posts
  const postL = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.56, 0.1), m.wood);
  postL.position.set(-0.32, 0.34, 0.12);
  const postR = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.56, 0.1), m.wood);
  postR.position.set(0.32, 0.34, 0.12);
  const topBar = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.1, 0.12), m.darkIron);
  topBar.position.set(0, 0.58, 0.12);
  group.add(postL, postR, topBar);

  // Pivoting throwing arm
  const armPivot = new THREE.Group();
  armPivot.position.set(0, 0.14, 0.05);
  const armBeam = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.95, 0.08), m.wood);
  armBeam.position.set(0, 0.45, 0);
  const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.12, 0.12, 12), m.darkIron);
  cup.position.set(0, 0.94, 0);
  armPivot.add(armBeam, cup);
  group.add(armPivot);

  return { group, armPivot };
}

export function createSiegeBoulder() {
  const m = makeMaterials();
  const group = new THREE.Group();
  const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.24, 1), m.stone);
  rock.castShadow = true;
  group.add(rock);

  // Iron bands & glowing pitch embers
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.23, 0.025, 6, 16), m.darkIron);
  group.add(band);
  const ember = new THREE.Mesh(new THREE.DodecahedronGeometry(0.15, 0), m.ember);
  ember.position.set(0.08, 0.1, 0.06);
  group.add(ember);

  const light = new THREE.PointLight('#ff6e24', 10, 6);
  group.add(light);
  return group;
}

/**
 * Heavy Medieval Crossbow + Iron Bolt (for Pawn vs Queen Ambush)
 */
export function createCrossbow() {
  const m = makeMaterials();
  const group = new THREE.Group();

  // Wooden stock along +Z
  const stock = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.09, 0.72), m.wood);
  stock.position.z = 0.2;
  group.add(stock);

  // Steel prod (bow arms)
  const prodL = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.035, 0.045), m.steel);
  prodL.position.set(-0.22, 0.02, 0.44);
  prodL.rotation.y = 0.28;
  const prodR = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.035, 0.045), m.steel);
  prodR.position.set(0.22, 0.02, 0.44);
  prodR.rotation.y = -0.28;
  group.add(prodL, prodR);

  // Iron stirrup at front
  const stirrup = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.014, 6, 12), m.darkIron);
  stirrup.rotation.x = Math.PI / 2;
  stirrup.position.set(0, 0, 0.6);
  group.add(stirrup);

  return group;
}

export function createCrossbowBolt() {
  const m = makeMaterials();
  const group = new THREE.Group();

  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.65, 8), m.wood);
  shaft.rotation.x = Math.PI / 2;
  group.add(shaft);

  const head = new THREE.Mesh(new THREE.ConeGeometry(0.042, 0.16, 4), m.steel);
  head.rotation.x = Math.PI / 2;
  head.position.z = 0.38;
  group.add(head);

  const fletch = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.012, 0.14), m.crimson);
  fletch.position.z = -0.25;
  group.add(fletch);

  return group;
}

/**
 * Heavy Spiked Iron Castle Portcullis Gate (for Rook vs Knight duel)
 */
export function createPortcullis() {
  const m = makeMaterials();
  const group = new THREE.Group();

  // 5 vertical iron bars with bottom spikes
  for (let i = -2; i <= 2; i++) {
    const x = i * 0.24;
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.055, 1.35, 0.055), m.darkIron);
    bar.position.set(x, 0.72, 0);
    bar.castShadow = true;
    group.add(bar);

    const spike = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.22, 4), m.steel);
    spike.rotation.x = Math.PI;
    spike.position.set(x, -0.02, 0);
    group.add(spike);
  }

  // 3 horizontal iron crossbars
  for (const y of [0.28, 0.76, 1.26]) {
    const cross = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.075, 0.075), m.darkIron);
    cross.position.set(0, y, 0);
    cross.castShadow = true;
    group.add(cross);
  }

  return group;
}

/**
 * Medieval Burning Clay Pitch / Greek Fire Flask (for Bishop vs Rook duel)
 */
export function createFireFlask() {
  const m = makeMaterials();
  const group = new THREE.Group();

  const jar = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 10), m.wood);
  jar.scale.set(1, 1.15, 1);
  group.add(jar);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 0.09, 10), m.wood);
  neck.position.y = 0.15;
  group.add(neck);

  const flame = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.22, 8), m.ember);
  flame.position.y = 0.28;
  group.add(flame);

  const light = new THREE.PointLight('#ff6a1a', 12, 6);
  light.position.y = 0.25;
  group.add(light);

  return group;
}
