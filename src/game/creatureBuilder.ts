import * as THREE from 'three';
import { AnimalTheme, CellCoord, CustomModelConfig, ExpressionState } from './types';
import { extractModelSwatches } from './modelLoader';
import { buildBentPolyominoModel } from './splineBend';

const BEND_COAT_TINTS = [0xffffff, 0xfff1de, 0xd9c2b2, 0xffe6cc, 0xebd8c4];

export interface CreatureVisual {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  outlineGroup: THREE.Group;
  warningGroup: THREE.Group;
  customSlot: THREE.Group;
  shadowGroup: THREE.Group;
  localCenter: THREE.Vector3;
  setExpression: (expr: ExpressionState) => void;
  setOutlined: (on: boolean) => void;
  setWarning: (on: boolean) => void;
  setCustomModel: (config: CustomModelConfig | null) => void;
  /** Subtle live eye-tracking toward pointer in piece-local XZ space */
  updateEyeLook: (localLookX: number, localLookZ: number) => void;
  /** Subtle living ear/gill/tail & blush animations */
  updateLife: (time: number, petExcitement: number, liftY: number) => void;
}

export const CELL_SIZE = 1.0;

interface Palette {
  body: number;
  belly: number;
  accent: number;
  earInner: number;
  prop: 'yuzu' | 'duck' | 'towel' | 'sprout' | 'fish' | 'toast' | 'bandana' | 'lotus' | 'crown';
  isAxolotl?: boolean;
}

const CAPY_PALETTES: Palette[] = [
  { body: 0x3b2c27, belly: 0x564038, accent: 0x241916, earInner: 0x8a6152, prop: 'yuzu' },
  { body: 0xe6a15c, belly: 0xf7d8b5, accent: 0x704224, earInner: 0xf5a89a, prop: 'sprout' },
  { body: 0xd9c7b2, belly: 0xf4ede3, accent: 0x6e5645, earInner: 0xf2b5aa, prop: 'towel' },
  { body: 0x9c6644, belly: 0xd4a373, accent: 0x4a2c1a, earInner: 0xe6a193, prop: 'duck' },
  { body: 0xfaf3e8, belly: 0xe6be8a, accent: 0x5c3a21, earInner: 0xf2a799, prop: 'fish' },
  { body: 0x7f5539, belly: 0xb08968, accent: 0x3b2214, earInner: 0xd99282, prop: 'yuzu' },
  { body: 0xc98a5b, belly: 0xedd3b8, accent: 0x59341d, earInner: 0xf4a595, prop: 'towel' },
];

const CORGI_PALETTES: Palette[] = [
  { body: 0x2b2d38, belly: 0xfaf6f0, accent: 0xd98a4e, earInner: 0xf4a8b8, prop: 'bandana' },
  { body: 0xf0a64b, belly: 0xfff8ee, accent: 0xc26e28, earInner: 0xf9b4c4, prop: 'toast' },
  { body: 0xded9d2, belly: 0xffffff, accent: 0x8a8f9e, earInner: 0xf2b3c2, prop: 'bandana' },
  { body: 0xd97d3a, belly: 0xfff6ea, accent: 0x8c4618, earInner: 0xf7acc0, prop: 'toast' },
  { body: 0xf3d4a0, belly: 0xfffdf9, accent: 0xb88446, earInner: 0xf7b0c0, prop: 'fish' },
  { body: 0xc46b33, belly: 0xfff4e6, accent: 0x6e3414, earInner: 0xf0a1b2, prop: 'bandana' },
  { body: 0xe8b068, belly: 0xfffaf2, accent: 0x9e632b, earInner: 0xf7b2c4, prop: 'yuzu' },
];

const FROG_PALETTES: Palette[] = [
  { body: 0x45855a, belly: 0xcbe8ba, accent: 0x234d32, earInner: 0xf497b6, prop: 'lotus' },
  { body: 0xf7a8c4, belly: 0xffe4ee, accent: 0xe85d92, earInner: 0xff6b9d, prop: 'crown', isAxolotl: true },
  { body: 0xc8b6ff, belly: 0xf0e9ff, accent: 0x8b6be6, earInner: 0xb084f5, prop: 'lotus', isAxolotl: true },
  { body: 0x7ec868, belly: 0xe4f7c8, accent: 0x3b7a33, earInner: 0xf7a1b5, prop: 'crown' },
  { body: 0xf6d860, belly: 0xfff5c4, accent: 0xc7921e, earInner: 0xf7a19a, prop: 'lotus' },
  { body: 0x67c5b8, belly: 0xd6f7f0, accent: 0x2d7a72, earInner: 0xf79cb8, prop: 'sprout' },
  { body: 0xffb5a7, belly: 0xffe5d9, accent: 0xe66c5c, earInner: 0xff7b89, prop: 'crown', isAxolotl: true },
];

function pickPalette(theme: AnimalTheme, variantIndex: number): Palette {
  const list =
    theme === 'capybara' ? CAPY_PALETTES : theme === 'corgi' ? CORGI_PALETTES : FROG_PALETTES;
  return list[Math.abs(variantIndex) % list.length];
}

function analyzeShape(localCells: CellCoord[]): {
  headIdx: number;
  tailIdx: number;
  headDir: [number, number];
  tailDir: [number, number];
} {
  if (localCells.length === 1) {
    return { headIdx: 0, tailIdx: 0, headDir: [0, -1], tailDir: [0, 1] };
  }

  const key = (c: number, r: number) => `${c},${r}`;
  const set = new Set(localCells.map(([c, r]) => key(c, r)));
  const neighborsOf = (c: number, r: number) => {
    const dirs: [number, number][] = [[0, -1], [1, 0], [0, 1], [-1, 0]];
    return dirs.filter(([dc, dr]) => set.has(key(c + dc, r + dr)));
  };

  const indexed = localCells.map(([c, r], idx) => ({ idx, c, r, nbs: neighborsOf(c, r) }));
  const endpoints = indexed.filter((x) => x.nbs.length === 1);
  const candidates = endpoints.length > 0 ? endpoints : indexed;
  candidates.sort((a, b) => a.r - b.r || a.c - b.c);
  const head = candidates[0];

  let tail = indexed[0];
  let bestDist = -1;
  for (const item of indexed) {
    const d = Math.abs(item.c - head.c) + Math.abs(item.r - head.r);
    if (d > bestDist) {
      bestDist = d;
      tail = item;
    }
  }

  const headDir: [number, number] = head.nbs.length > 0 ? [-head.nbs[0][0], -head.nbs[0][1]] : [0, -1];
  const tailDir: [number, number] = tail.nbs.length > 0 ? [-tail.nbs[0][0], -tail.nbs[0][1]] : [0, 1];
  return { headIdx: head.idx, tailIdx: tail.idx, headDir, tailDir };
}

function buildAccessory(prop: Palette['prop']): THREE.Group {
  const g = new THREE.Group();
  if (prop === 'yuzu') {
    const fruit = new THREE.Mesh(
      new THREE.SphereGeometry(0.145, 16, 14),
      new THREE.MeshStandardMaterial({ color: 0xffa61a, roughness: 0.2, metalness: 0.05 })
    );
    fruit.scale.set(1.06, 0.88, 1.06);
    fruit.castShadow = true;
    g.add(fruit);
    const leaf = new THREE.Mesh(
      new THREE.SphereGeometry(0.065, 10, 8),
      new THREE.MeshStandardMaterial({ color: 0x3ca34b, roughness: 0.45 })
    );
    leaf.scale.set(1.5, 0.3, 0.75);
    leaf.position.set(0.05, 0.13, -0.02);
    leaf.rotation.z = 0.28;
    g.add(leaf);
  } else if (prop === 'duck') {
    const matY = new THREE.MeshStandardMaterial({ color: 0xffd633, roughness: 0.26 });
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.13, 14, 12), matY);
    body.scale.set(1.1, 0.85, 1.25);
    body.castShadow = true;
    g.add(body);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.095, 14, 12), matY);
    head.position.set(0, 0.11, -0.06);
    g.add(head);
    const beak = new THREE.Mesh(
      new THREE.ConeGeometry(0.042, 0.08, 10),
      new THREE.MeshStandardMaterial({ color: 0xff7b24, roughness: 0.35 })
    );
    beak.rotation.x = -Math.PI / 2;
    beak.position.set(0, 0.1, -0.15);
    g.add(beak);
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0x1a1a1a });
    for (const sx of [-1, 1]) {
      const e = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 8), eyeMat);
      e.position.set(sx * 0.045, 0.13, -0.125);
      g.add(e);
    }
  } else if (prop === 'towel') {
    const towel = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.085, 0.24),
      new THREE.MeshStandardMaterial({ color: 0xfffaf0, roughness: 0.85 })
    );
    towel.castShadow = true;
    g.add(towel);
    const stripe = new THREE.Mesh(
      new THREE.BoxGeometry(0.325, 0.022, 0.06),
      new THREE.MeshStandardMaterial({ color: 0x7cc4b4, roughness: 0.78 })
    );
    stripe.position.y = 0.036;
    g.add(stripe);
  } else if (prop === 'sprout') {
    const stemMat = new THREE.MeshStandardMaterial({ color: 0x4ead5b, roughness: 0.4 });
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.14, 8), stemMat);
    stem.position.y = 0.06;
    g.add(stem);
    for (const sx of [-1, 1]) {
      const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 8), stemMat);
      leaf.scale.set(1.4, 0.35, 0.8);
      leaf.position.set(sx * 0.065, 0.13, 0);
      leaf.rotation.z = sx * -0.4;
      g.add(leaf);
    }
  } else if (prop === 'fish') {
    const fishMat = new THREE.MeshStandardMaterial({ color: 0x4ba8e8, roughness: 0.3 });
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 10), fishMat);
    body.scale.set(1.55, 0.65, 0.85);
    g.add(body);
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.12, 8), fishMat);
    tail.rotation.z = -Math.PI / 2;
    tail.position.set(0.16, 0, 0);
    g.add(tail);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 8), new THREE.MeshBasicMaterial({ color: 0x111827 }));
    eye.position.set(-0.08, 0.05, 0.04);
    g.add(eye);
  } else if (prop === 'toast') {
    const crust = new THREE.Mesh(
      new THREE.BoxGeometry(0.26, 0.065, 0.26),
      new THREE.MeshStandardMaterial({ color: 0xc97b38, roughness: 0.7 })
    );
    g.add(crust);
    const crumb = new THREE.Mesh(
      new THREE.BoxGeometry(0.21, 0.07, 0.21),
      new THREE.MeshStandardMaterial({ color: 0xfff1cf, roughness: 0.78 })
    );
    g.add(crumb);
    const butter = new THREE.Mesh(
      new THREE.BoxGeometry(0.085, 0.03, 0.085),
      new THREE.MeshStandardMaterial({ color: 0xffe066, roughness: 0.22 })
    );
    butter.position.y = 0.042;
    butter.rotation.y = 0.35;
    g.add(butter);
  } else if (prop === 'bandana') {
    const scarf = new THREE.Mesh(
      new THREE.ConeGeometry(0.16, 0.19, 3),
      new THREE.MeshStandardMaterial({ color: 0xe63946, roughness: 0.6 })
    );
    scarf.rotation.x = Math.PI / 2;
    scarf.scale.set(1.1, 1.0, 0.35);
    g.add(scarf);
  } else if (prop === 'lotus') {
    const pad = new THREE.Mesh(
      new THREE.CylinderGeometry(0.17, 0.17, 0.03, 18),
      new THREE.MeshStandardMaterial({ color: 0x4ca95c, roughness: 0.4 })
    );
    g.add(pad);
    const petalMat = new THREE.MeshStandardMaterial({ color: 0xff8fab, roughness: 0.3 });
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const p = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 8), petalMat);
      p.scale.set(0.8, 0.6, 1.5);
      p.position.set(Math.cos(a) * 0.055, 0.04, Math.sin(a) * 0.055);
      p.rotation.y = -a;
      g.add(p);
    }
    const core = new THREE.Mesh(
      new THREE.SphereGeometry(0.04, 10, 8),
      new THREE.MeshStandardMaterial({ color: 0xffd166, roughness: 0.26 })
    );
    core.position.y = 0.055;
    g.add(core);
  } else if (prop === 'crown') {
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xffcb3d, roughness: 0.2, metalness: 0.4 });
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.095, 0.075, 12), goldMat);
    g.add(base);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.07, 6), goldMat);
      tip.position.set(Math.cos(a) * 0.085, 0.06, Math.sin(a) * 0.085);
      g.add(tip);
    }
  }
  return g;
}

export function buildCreatureVisual(
  localCells: CellCoord[],
  theme: AnimalTheme,
  variantIndex: number,
  warningTex: THREE.CanvasTexture,
  shadowTex: THREE.CanvasTexture
): CreatureVisual {
  const root = new THREE.Group();
  const shadowGroup = new THREE.Group();
  const bodyGroup = new THREE.Group();
  const outlineGroup = new THREE.Group();
  const warningGroup = new THREE.Group();
  const customSlot = new THREE.Group();
  customSlot.visible = false;

  root.add(shadowGroup);
  root.add(bodyGroup);
  root.add(outlineGroup);
  root.add(warningGroup);
  root.add(customSlot);

  const pal = pickPalette(theme, variantIndex);

  let sumX = 0;
  let sumZ = 0;
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const [c, r] of localCells) {
    const wx = c * CELL_SIZE;
    const wz = r * CELL_SIZE;
    sumX += wx;
    sumZ += wz;
    if (wx < minX) minX = wx;
    if (wx > maxX) maxX = wx;
    if (wz < minZ) minZ = wz;
    if (wz > maxZ) maxZ = wz;
  }
  const cx = sumX / localCells.length;
  const cz = sumZ / localCells.length;
  const localCenter = new THREE.Vector3(cx, 0, cz);

  const bodyMat = new THREE.MeshStandardMaterial({
    color: pal.body,
    roughness: theme === 'frog' ? 0.2 : 0.56,
    metalness: 0.03,
    envMapIntensity: theme === 'frog' ? 1.35 : 0.9,
  });
  const bellyMat = new THREE.MeshStandardMaterial({
    color: pal.belly,
    roughness: theme === 'frog' ? 0.24 : 0.64,
    envMapIntensity: 0.85,
  });
  const accentMat = new THREE.MeshStandardMaterial({ color: pal.accent, roughness: 0.48 });
  const earInnerMat = new THREE.MeshStandardMaterial({ color: pal.earInner, roughness: 0.55 });
  const outlineMat = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.BackSide });
  const warningMat = new THREE.MeshBasicMaterial({
    map: warningTex,
    transparent: true,
    opacity: 0.78,
    depthWrite: false,
  });

  const bodyY = 0.28;
  const cellRadius = 0.455;
  const cellHeightScale = 0.66;

  const addBlob = (x: number, y: number, z: number, sx: number, sy: number, sz: number) => {
    const geo = new THREE.SphereGeometry(1, 22, 16);
    const m = new THREE.Mesh(geo, bodyMat);
    m.position.set(x, y, z);
    m.scale.set(sx, sy, sz);
    m.castShadow = true;
    m.receiveShadow = true;
    bodyGroup.add(m);

    const om = new THREE.Mesh(geo, outlineMat);
    om.position.set(x, y, z);
    om.scale.set(sx + 0.068, sy + 0.045, sz + 0.068);
    outlineGroup.add(om);

    const wm = new THREE.Mesh(geo, warningMat);
    wm.position.set(x, y + 0.015, z);
    wm.scale.set(sx + 0.025, sy + 0.025, sz + 0.025);
    warningGroup.add(wm);
  };

  const addBridge = (x: number, y: number, z: number, horizX: boolean) => {
    const geo = new THREE.CapsuleGeometry(cellRadius, CELL_SIZE, 12, 20);
    const rotX = horizX ? 0 : Math.PI / 2;
    const rotZ = horizX ? Math.PI / 2 : 0;

    const m = new THREE.Mesh(geo, bodyMat);
    m.position.set(x, y, z);
    m.rotation.set(rotX, 0, rotZ);
    m.scale.set(horizX ? cellHeightScale : 1, 1, horizX ? 1 : cellHeightScale);
    m.castShadow = true;
    m.receiveShadow = true;
    bodyGroup.add(m);

    const om = new THREE.Mesh(geo, outlineMat);
    om.position.set(x, y, z);
    om.rotation.set(rotX, 0, rotZ);
    const outR = (cellRadius + 0.068) / cellRadius;
    const outH = (cellRadius * cellHeightScale + 0.045) / (cellRadius * cellHeightScale);
    om.scale.set(horizX ? cellHeightScale * outH : outR, 1, horizX ? outR : cellHeightScale * outH);
    outlineGroup.add(om);

    const wm = new THREE.Mesh(geo, warningMat);
    wm.position.set(x, y + 0.015, z);
    wm.rotation.set(rotX, 0, rotZ);
    const wR = (cellRadius + 0.025) / cellRadius;
    wm.scale.set(horizX ? cellHeightScale * wR : wR, 1, horizX ? wR : cellHeightScale * wR);
    warningGroup.add(wm);
  };

  const coords = localCells.map(([c, r]) => ({
    c,
    r,
    x: c * CELL_SIZE - cx,
    z: r * CELL_SIZE - cz,
  }));

  // Soft baked contact ambient-occlusion shadow discs under every cell!
  const aoMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
  });
  const aoGeo = new THREE.PlaneGeometry(1.18, 1.18);
  for (const pt of coords) {
    const ao = new THREE.Mesh(aoGeo, aoMat);
    ao.rotation.x = -Math.PI / 2;
    ao.position.set(pt.x, 0.018, pt.z);
    shadowGroup.add(ao);
    addBlob(pt.x, bodyY, pt.z, cellRadius, cellRadius * cellHeightScale, cellRadius);
  }

  const coordKey = new Map<string, (typeof coords)[0]>();
  coords.forEach((pt) => coordKey.set(`${pt.c},${pt.r}`, pt));

  for (const pt of coords) {
    for (const [dc, dr] of [[1, 0], [0, 1]] as [number, number][]) {
      const nb = coordKey.get(`${pt.c + dc},${pt.r + dr}`);
      if (!nb) continue;
      addBridge((pt.x + nb.x) * 0.5, bodyY, (pt.z + nb.z) * 0.5, dc !== 0);
    }
    const right = coordKey.get(`${pt.c + 1},${pt.r}`);
    const down = coordKey.get(`${pt.c},${pt.r + 1}`);
    const diag = coordKey.get(`${pt.c + 1},${pt.r + 1}`);
    if (right && down && diag) {
      addBlob(
        (pt.x + diag.x) * 0.5,
        bodyY,
        (pt.z + diag.z) * 0.5,
        CELL_SIZE * 0.58,
        cellRadius * cellHeightScale,
        CELL_SIZE * 0.58
      );
    }
  }

  const { headIdx, tailIdx, headDir, tailDir } = analyzeShape(localCells);
  const headPt = coords[headIdx];
  const tailPt = coords[tailIdx];
  const headYaw = Math.atan2(headDir[0], -headDir[1]);
  const tailYaw = Math.atan2(tailDir[0], -tailDir[1]);

  const headGroup = new THREE.Group();
  headGroup.position.set(headPt.x, bodyY + 0.24, headPt.z);
  headGroup.rotation.y = -headYaw;
  bodyGroup.add(headGroup);

  const wiggleParts: { obj: THREE.Object3D; baseZ: number; dir: number }[] = [];

  if (theme === 'capybara') {
    for (const sx of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.115, 12, 10), bodyMat);
      ear.scale.set(0.75, 0.65, 1.0);
      ear.position.set(sx * 0.34, 0.02, -0.18);
      headGroup.add(ear);
      wiggleParts.push({ obj: ear, baseZ: 0, dir: sx });
      const inner = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 8), earInnerMat);
      inner.position.set(sx * 0.34, 0.045, -0.18);
      headGroup.add(inner);
    }
    const snout = new THREE.Mesh(new THREE.SphereGeometry(0.21, 16, 12), bellyMat);
    snout.scale.set(1.18, 0.56, 0.88);
    snout.position.set(0, 0.08, -0.18);
    headGroup.add(snout);
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.082, 12, 10), accentMat);
    nose.scale.set(1.35, 0.55, 0.85);
    nose.position.set(0, 0.16, -0.26);
    headGroup.add(nose);
  } else if (theme === 'corgi') {
    for (const sx of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.145, 0.26, 12), bodyMat);
      ear.position.set(sx * 0.28, 0.11, -0.22);
      ear.rotation.z = sx * -0.45;
      ear.rotation.x = -0.35;
      ear.castShadow = true;
      headGroup.add(ear);
      wiggleParts.push({ obj: ear, baseZ: sx * -0.45, dir: sx });
      const inner = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.18, 10), earInnerMat);
      inner.position.set(sx * 0.27, 0.125, -0.21);
      inner.rotation.z = sx * -0.45;
      inner.rotation.x = -0.32;
      headGroup.add(inner);
    }
    const blaze = new THREE.Mesh(new THREE.SphereGeometry(0.17, 14, 12), bellyMat);
    blaze.scale.set(1.25, 0.5, 1.0);
    blaze.position.set(0, 0.08, -0.17);
    headGroup.add(blaze);
    const nose = new THREE.Mesh(
      new THREE.SphereGeometry(0.068, 12, 10),
      new THREE.MeshStandardMaterial({ color: 0x1e1b18, roughness: 0.18 })
    );
    nose.scale.set(1.15, 0.7, 0.9);
    nose.position.set(0, 0.155, -0.25);
    headGroup.add(nose);
  } else {
    if (pal.isAxolotl) {
      const gillMat = new THREE.MeshStandardMaterial({ color: pal.earInner, roughness: 0.3 });
      for (const sx of [-1, 1]) {
        for (let gi = -1; gi <= 1; gi++) {
          const gill = new THREE.Mesh(new THREE.CapsuleGeometry(0.036, 0.15, 6, 10), gillMat);
          gill.position.set(sx * 0.42, 0.04, -0.02 + gi * 0.11);
          gill.rotation.z = sx * (Math.PI / 2 - 0.25);
          gill.rotation.y = sx * gi * 0.28;
          headGroup.add(gill);
          wiggleParts.push({ obj: gill, baseZ: sx * (Math.PI / 2 - 0.25), dir: sx });
        }
      }
    } else {
      for (const sx of [-1, 1]) {
        const dome = new THREE.Mesh(new THREE.SphereGeometry(0.135, 14, 12), bodyMat);
        dome.position.set(sx * 0.22, 0.11, -0.18);
        headGroup.add(dome);
      }
    }
    const smile = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.02, 8, 16, Math.PI), accentMat);
    smile.rotation.x = Math.PI / 2;
    smile.rotation.z = Math.PI;
    smile.position.set(0, 0.13, -0.14);
    headGroup.add(smile);
  }

  // Rosy kawaii cheeks (brighten on petting!)
  const blushMat = new THREE.MeshBasicMaterial({ color: 0xff85a6, transparent: true, opacity: 0.7 });
  const cheekMeshes: THREE.Mesh[] = [];
  for (const sx of [-1, 1]) {
    const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.074, 10, 8), blushMat);
    cheek.scale.set(1.25, 0.28, 0.9);
    cheek.position.set(sx * 0.24, 0.125, -0.08);
    headGroup.add(cheek);
    cheekMeshes.push(cheek);
  }

  // === DYNAMIC EXPRESSIONS WITH LIVE EYE-TRACKING PUPILS ===
  const eyeY = theme === 'frog' && !pal.isAxolotl ? 0.21 : 0.145;
  const eyeZ = theme === 'frog' && !pal.isAxolotl ? -0.19 : -0.06;
  const eyeSpread = theme === 'frog' && !pal.isAxolotl ? 0.22 : 0.19;

  const darkEyeMat = new THREE.MeshStandardMaterial({ color: 0x16161d, roughness: 0.08, envMapIntensity: 1.5 });
  const glintMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const whiteEyeMat = new THREE.MeshBasicMaterial({ color: 0xffffff });

  const idleEyes = new THREE.Group();
  const trackPupils: { group: THREE.Group; baseX: number; baseZ: number }[] = [];
  for (const sx of [-1, 1]) {
    const eyePod = new THREE.Group();
    eyePod.position.set(sx * eyeSpread, eyeY, eyeZ);
    const e = new THREE.Mesh(new THREE.SphereGeometry(0.066, 12, 10), darkEyeMat);
    e.scale.set(1.0, 0.55, 1.05);
    eyePod.add(e);
    const gl = new THREE.Mesh(new THREE.SphereGeometry(0.024, 8, 8), glintMat);
    gl.position.set(-0.02, 0.033, -0.02);
    eyePod.add(gl);
    idleEyes.add(eyePod);
    trackPupils.push({ group: eyePod, baseX: sx * eyeSpread, baseZ: eyeZ });
  }
  headGroup.add(idleEyes);

  const grabbedEyes = new THREE.Group();
  for (const sx of [-1, 1]) {
    const ring = new THREE.Mesh(new THREE.SphereGeometry(0.088, 12, 10), whiteEyeMat);
    ring.scale.set(1.05, 0.45, 1.1);
    ring.position.set(sx * eyeSpread, eyeY, eyeZ);
    grabbedEyes.add(ring);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.056, 12, 10), darkEyeMat);
    pupil.scale.set(1.0, 0.55, 1.05);
    pupil.position.set(sx * eyeSpread, eyeY + 0.022, eyeZ - 0.01);
    grabbedEyes.add(pupil);
    const gl = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 8), glintMat);
    gl.position.set(sx * eyeSpread - 0.018, eyeY + 0.05, eyeZ - 0.025);
    grabbedEyes.add(gl);
  }
  grabbedEyes.visible = false;
  headGroup.add(grabbedEyes);

  const happyEyes = new THREE.Group();
  for (const sx of [-1, 1]) {
    const arc = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.018, 8, 14, Math.PI), darkEyeMat);
    arc.rotation.x = Math.PI / 2;
    arc.rotation.z = Math.PI;
    arc.position.set(sx * eyeSpread, eyeY + 0.01, eyeZ);
    happyEyes.add(arc);
  }
  happyEyes.visible = false;
  headGroup.add(happyEyes);

  const angryEyes = new THREE.Group();
  for (const sx of [-1, 1]) {
    const bar1 = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.03, 0.028), darkEyeMat);
    bar1.position.set(sx * eyeSpread, eyeY + 0.02, eyeZ - 0.02);
    bar1.rotation.y = sx * 0.55;
    angryEyes.add(bar1);
    const bar2 = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.03, 0.028), darkEyeMat);
    bar2.position.set(sx * eyeSpread, eyeY + 0.02, eyeZ + 0.02);
    bar2.rotation.y = -sx * 0.55;
    angryEyes.add(bar2);
  }
  angryEyes.visible = false;
  headGroup.add(angryEyes);

  // Cute front paws
  const pawMat = theme === 'corgi' ? bellyMat : accentMat;
  const pawPadMat = new THREE.MeshBasicMaterial({ color: 0xf497b6 });
  for (const sx of [-1, 1]) {
    const paw = new THREE.Mesh(new THREE.SphereGeometry(0.095, 10, 8), pawMat);
    paw.scale.set(0.85, 0.55, 1.15);
    paw.position.set(sx * 0.34, -0.05, 0.14);
    headGroup.add(paw);
  }

  const tailGroup = new THREE.Group();
  tailGroup.position.set(tailPt.x, bodyY + 0.06, tailPt.z);
  tailGroup.rotation.y = -tailYaw;
  bodyGroup.add(tailGroup);

  if (theme === 'corgi') {
    for (const sx of [-1, 1]) {
      const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.17, 14, 12), bellyMat);
      cheek.position.set(sx * 0.12, 0.04, -0.28);
      tailGroup.add(cheek);
      const foot = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 8), bellyMat);
      foot.scale.set(0.85, 0.55, 1.2);
      foot.position.set(sx * 0.23, -0.04, -0.25);
      tailGroup.add(foot);
      const bean = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 8), pawPadMat);
      bean.position.set(sx * 0.23, -0.01, -0.32);
      tailGroup.add(bean);
    }
  } else if (theme === 'frog' && pal.isAxolotl) {
    const fin = new THREE.Mesh(
      new THREE.SphereGeometry(0.16, 12, 10),
      new THREE.MeshStandardMaterial({ color: pal.earInner, roughness: 0.28 })
    );
    fin.scale.set(0.45, 0.55, 1.65);
    fin.position.set(0, 0.02, -0.36);
    tailGroup.add(fin);
    wiggleParts.push({ obj: fin, baseZ: 0, dir: 1 });
  } else {
    for (const sx of [-1, 1]) {
      const foot = new THREE.Mesh(new THREE.SphereGeometry(0.088, 10, 8), pawMat);
      foot.scale.set(0.9, 0.52, 1.15);
      foot.position.set(sx * 0.24, -0.04, -0.24);
      tailGroup.add(foot);
    }
    const nub = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 8), accentMat);
    nub.position.set(0, 0.02, -0.35);
    tailGroup.add(nub);
  }

  const accessory = buildAccessory(pal.prop);
  if (localCells.length === 1) {
    accessory.position.set(0, 0.24, 0.08);
    accessory.scale.setScalar(0.82);
    headGroup.add(accessory);
  } else {
    const midPt = coords[Math.min(1, coords.length - 1)];
    accessory.position.set(midPt.x, bodyY + 0.34, midPt.z);
    bodyGroup.add(accessory);
  }

  outlineGroup.visible = false;
  warningGroup.visible = false;

  const setExpression = (expr: ExpressionState) => {
    idleEyes.visible = expr === 'idle';
    grabbedEyes.visible = expr === 'grabbed';
    happyEyes.visible = expr === 'happy';
    angryEyes.visible = expr === 'angry';
  };

  const setOutlined = (on: boolean) => {
    outlineGroup.visible = on;
  };

  const setWarning = (on: boolean) => {
    warningGroup.visible = on;
  };

  /**
   * High-craft external / 1-click 3D model replacement across ANY polyomino shape!
   * - `bend`: true spline vertex-bending — bends a long sausage/loaf 3D model cleanly into I, L, Z, U, 2x2 & 1x1 shapes while locking head/tail proportions!
   * - `plush`: seamless silky capsule-bridged color-matched mochi plush body + 3D hero cleanly nestled at the head!
   * - `squad`: thick rounded pastel macaron cloud-cushion + Hero Leader & lively smaller Chibi Buddies on every cell!
   * - `showcase`: rounded pastel macaron cushion + ONE full-size, zero-distortion 3D Hero Figurine anchored on the central cell!
   */
  const setCustomModel = (config: CustomModelConfig | null) => {
    // Cleanly dispose any previously cloned bent geometries to prevent GPU leaks on large Meshy GLBs
    customSlot.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh && obj.userData.isBentClone) {
        (obj as THREE.Mesh).geometry.dispose();
      }
    });
    while (customSlot.children.length > 0) {
      customSlot.remove(customSlot.children[0]);
    }
    if (!config) {
      customSlot.visible = false;
      bodyGroup.visible = true;
      return;
    }

    const { model, style, pose, rotDeg, scale: userScale } = config;

    if (style === 'bend') {
      const bent = buildBentPolyominoModel(model, coords, headIdx, tailIdx, {
        rotDeg,
        userScale,
        coatTintHex: BEND_COAT_TINTS[variantIndex % BEND_COAT_TINTS.length],
      });
      customSlot.add(bent);
      customSlot.visible = true;
      bodyGroup.visible = false;
      return;
    }

    const swatches = extractModelSwatches(model);
    const sw = swatches[variantIndex % swatches.length];

    // Pre-measure raw model dimensions once
    const sample = model.clone(true);
    const rawBox = new THREE.Box3().setFromObject(sample);
    const rawSize = new THREE.Vector3();
    rawBox.getSize(rawSize);
    const maxDim = Math.max(rawSize.x, rawSize.y, rawSize.z, 0.001);

    // Camera-friendly face-up tilt angle (camera is ~80 deg overhead from +Z):
    // Negative X rotation tilts a standard +Z-facing glTF/Meshy character's face UP toward the camera!
    const poseRad =
      pose === 'flat' ? -1.36 : pose === 'upright' ? -0.36 : -0.94;

    const makeNormalizedModel = (
      targetSpan: number,
      baseY: number,
      alignYawRad: number
    ) => {
      const outer = new THREE.Group();
      outer.rotation.y = alignYawRad;

      const poseHolder = new THREE.Group();
      poseHolder.rotation.x = poseRad;

      const inner = model.clone(true);
      const s = (targetSpan / maxDim) * userScale;
      inner.scale.setScalar(s);
      // Spin around the model's OWN vertical axis first so "Turn Front 90°" fixes any backwards/sideways Meshy export!
      inner.rotation.y = THREE.MathUtils.degToRad(rotDeg);

      poseHolder.add(inner);
      poseHolder.updateMatrixWorld(true);
      const postBox = new THREE.Box3().setFromObject(poseHolder);
      const postCenter = new THREE.Vector3();
      postBox.getCenter(postCenter);
      poseHolder.position.set(-postCenter.x, -postBox.min.y + baseY, -postCenter.z);

      outer.add(poseHolder);
      return outer;
    };

    // Helper: silky continuous capsule-bridged plush cushion or mochi body matching the exact polyomino footprint
    const addSmoothPolyominoForm = (
      mat: THREE.Material,
      radius: number,
      heightScale: number,
      yCenter: number,
      tuckHeadCell = false
    ) => {
      const sphereGeo = new THREE.SphereGeometry(1, 22, 16);
      coords.forEach((pt, idx) => {
        const isTuckedHead = tuckHeadCell && idx === headIdx;
        const r = isTuckedHead ? radius * 0.84 : radius;
        const h = isTuckedHead ? r * heightScale * 0.72 : r * heightScale;
        const m = new THREE.Mesh(sphereGeo, mat);
        m.position.set(pt.x, isTuckedHead ? yCenter - 0.04 : yCenter, pt.z);
        m.scale.set(r, h, r);
        m.castShadow = true;
        m.receiveShadow = true;
        customSlot.add(m);
      });

      const bridgeGeo = new THREE.CapsuleGeometry(radius, CELL_SIZE, 12, 20);
      for (const pt of coords) {
        for (const [dc, dr] of [[1, 0], [0, 1]] as [number, number][]) {
          const nb = coordKey.get(`${pt.c + dc},${pt.r + dr}`);
          if (!nb) continue;
          const horizX = dc !== 0;
          const b = new THREE.Mesh(bridgeGeo, mat);
          b.position.set((pt.x + nb.x) * 0.5, yCenter, (pt.z + nb.z) * 0.5);
          b.rotation.set(horizX ? 0 : Math.PI / 2, 0, horizX ? Math.PI / 2 : 0);
          b.scale.set(horizX ? heightScale : 1, 1, horizX ? 1 : heightScale);
          b.castShadow = true;
          b.receiveShadow = true;
          customSlot.add(b);
        }
        // Fill 2x2 center dimple smoothly
        const right = coordKey.get(`${pt.c + 1},${pt.r}`);
        const down = coordKey.get(`${pt.c},${pt.r + 1}`);
        const diag = coordKey.get(`${pt.c + 1},${pt.r + 1}`);
        if (right && down && diag) {
          const fill = new THREE.Mesh(sphereGeo, mat);
          fill.position.set((pt.x + diag.x) * 0.5, yCenter, (pt.z + diag.z) * 0.5);
          fill.scale.set(CELL_SIZE * 0.57, radius * heightScale, CELL_SIZE * 0.57);
          fill.castShadow = true;
          fill.receiveShadow = true;
          customSlot.add(fill);
        }
      }
    };

    const plushBodyMat = new THREE.MeshStandardMaterial({
      color: sw.body,
      roughness: 0.46,
      metalness: 0.02,
      envMapIntensity: 0.65,
    });
    const plushBellyMat = new THREE.MeshStandardMaterial({
      color: sw.belly,
      roughness: 0.55,
      envMapIntensity: 0.55,
    });
    const scarfMat = new THREE.MeshStandardMaterial({
      color: sw.scarf,
      roughness: 0.48,
      metalness: 0.03,
    });
    const cushionMat = new THREE.MeshStandardMaterial({
      color: sw.cushion,
      roughness: 0.72,
      metalness: 0.01,
      envMapIntensity: 0.35,
    });

    if (style === 'plush') {
      if (localCells.length === 1) {
        // 1x1 Pocket Hero: cozy pastel soft mat + big proud 3D buddy looking right at camera!
        const matDisk = new THREE.Mesh(new THREE.SphereGeometry(1, 22, 14), cushionMat);
        matDisk.scale.set(0.45, 0.09, 0.45);
        matDisk.position.set(0, 0.06, 0);
        matDisk.receiveShadow = true;
        customSlot.add(matDisk);

        const hero = makeNormalizedModel(1.06, 0.07, -headYaw);
        customSlot.add(hero);
      } else {
        // Multi-cell Plush Buddy: silky color-matched continuous mochi body + cute scarf + fluffy tail + 3D Hero at head!
        addSmoothPolyominoForm(plushBodyMat, 0.445, 0.64, 0.27, true);

        // Cute sleek plush collar/scarf bridging the 3D Hero cleanly into the mochi body
        const neck = new THREE.Group();
        neck.position.set(
          headPt.x - headDir[0] * 0.28,
          0.25,
          headPt.z - headDir[1] * 0.28
        );
        neck.rotation.y = -headYaw;
        const scarfRing = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.056, 10, 22), scarfMat);
        scarfRing.scale.set(1.06, 0.76, 1.0);
        scarfRing.castShadow = true;
        neck.add(scarfRing);
        const knot = new THREE.Mesh(new THREE.SphereGeometry(0.072, 12, 10), scarfMat);
        knot.position.set(0, 0.22, 0.02);
        neck.add(knot);
        customSlot.add(neck);

        // Cute matching fluffy pom-pom tail at the back cell!
        const tailPom = new THREE.Mesh(new THREE.SphereGeometry(0.145, 14, 12), plushBellyMat);
        tailPom.position.set(
          tailPt.x + tailDir[0] * 0.44,
          0.26,
          tailPt.z + tailDir[1] * 0.44
        );
        tailPom.castShadow = true;
        customSlot.add(tailPom);

        // Subtle stubby plush feet peeking near tail/body sides
        const tailAlign = new THREE.Group();
        tailAlign.position.set(tailPt.x, 0.14, tailPt.z);
        tailAlign.rotation.y = -tailYaw;
        for (const sx of [-1, 1]) {
          const paw = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 10), plushBellyMat);
          paw.scale.set(0.85, 0.62, 1.15);
          paw.position.set(sx * 0.26, 0, -0.32);
          tailAlign.add(paw);
        }
        customSlot.add(tailAlign);

        // Mount the 3D Hero cleanly at the head cell, aligned outward & gazing right up at camera!
        const hero = makeNormalizedModel(1.08, 0.16, -headYaw);
        hero.position.set(headPt.x + headDir[0] * 0.05, 0, headPt.z + headDir[1] * 0.05);
        customSlot.add(hero);
      }
    } else if (style === 'squad') {
      // Cozy Squad: plump rounded pastel macaron cloud-cushion + Hero Leader & playful smaller Chibi Buddies!
      addSmoothPolyominoForm(cushionMat, 0.46, 0.34, 0.12, false);

      coords.forEach((pt, idx) => {
        const isLeader = idx === headIdx;
        const span = isLeader ? 0.96 : 0.78;
        const playfulYaw = isLeader ? 0 : (idx % 2 === 0 ? 1 : -1) * 0.18;
        const buddy = makeNormalizedModel(span, 0.19, playfulYaw);
        buddy.position.set(pt.x, 0, pt.z);
        customSlot.add(buddy);
      });
    } else {
      // Single Hero Showcase: rounded macaron cushion covering exact cells + ONE big zero-distortion 3D Hero!
      addSmoothPolyominoForm(cushionMat, 0.46, 0.34, 0.12, false);

      // Find the grid cell closest to the geometric centroid so the hero ALWAYS sits squarely on a real cell!
      let anchor = coords[0];
      let bestDist = Infinity;
      for (const pt of coords) {
        const d = pt.x * pt.x + pt.z * pt.z;
        if (d < bestDist) {
          bestDist = d;
          anchor = pt;
        }
      }

      // Cute quilted button dots sitting cleanly ON TOP of secondary cushion cells so exact shape reads crisply!
      for (const pt of coords) {
        if (pt === anchor) continue;
        const dot = new THREE.Mesh(new THREE.SphereGeometry(0.115, 14, 10), scarfMat);
        dot.scale.set(1, 0.34, 1);
        dot.position.set(pt.x, 0.285, pt.z);
        customSlot.add(dot);
      }

      const heroSpan = localCells.length === 1 ? 1.08 : 1.34;
      const hero = makeNormalizedModel(heroSpan, 0.19, 0);
      hero.position.set(anchor.x, 0, anchor.z);
      customSlot.add(hero);
    }

    customSlot.visible = true;
    bodyGroup.visible = false;
  };

  const updateEyeLook = (localLookX: number, localLookZ: number) => {
    if (!idleEyes.visible) return;
    // Transform look vector into headGroup local frame
    const cos = Math.cos(headYaw);
    const sin = Math.sin(headYaw);
    const rx = localLookX * cos - localLookZ * sin;
    const rz = localLookX * sin + localLookZ * cos;
    const len = Math.hypot(rx, rz);
    const mag = Math.min(1, len / 2.2) * 0.028;
    const ox = len > 0.05 ? (rx / len) * mag : 0;
    const oz = len > 0.05 ? (rz / len) * mag : 0;
    for (const tp of trackPupils) {
      tp.group.position.x = tp.baseX + ox;
      tp.group.position.z = tp.baseZ + oz;
    }
  };

  const updateLife = (time: number, petExcitement: number, liftY: number) => {
    // Contact shadow softens & spreads slightly as creature lifts off the mat
    const shadowScale = 1 + liftY * 0.32;
    shadowGroup.scale.set(shadowScale, 1, shadowScale);
    shadowGroup.position.y = -liftY;
    aoMat.opacity = Math.max(0.14, 0.42 - liftY * 0.34);

    // Subtle ear / gill / tail micro-wiggle (amplifies playfully when petted!)
    const amp = 0.035 + petExcitement * 0.2;
    const freq = 3.2 + petExcitement * 16;
    for (const wp of wiggleParts) {
      wp.obj.rotation.z = wp.baseZ + Math.sin(time * freq) * amp * wp.dir;
    }

    // Rosy cheeks glow warmer & puff slightly when petted!
    const blushScale = 1 + petExcitement * 0.38;
    blushMat.opacity = Math.min(0.98, 0.68 + petExcitement * 0.3);
    for (const ch of cheekMeshes) {
      ch.scale.set(1.25 * blushScale, 0.28, 0.9 * blushScale);
    }
  };

  return {
    root,
    bodyGroup,
    outlineGroup,
    warningGroup,
    customSlot,
    shadowGroup,
    localCenter,
    setExpression,
    setOutlined,
    setWarning,
    setCustomModel,
    updateEyeLook,
    updateLife,
  };
}
