import * as THREE from 'three';

export interface GridPt {
  c: number;
  r: number;
  x: number;
  z: number;
}

interface SpineSample {
  px: number;
  pz: number;
  tx: number;
  tz: number;
  rx: number;
  rz: number;
  kappa: number; // signed curvature (for inner-corner fold guard)
}

interface SpineLUT {
  samples: SpineSample[];
  totalLen: number;
}

export interface PolyominoDecomposition {
  spine: GridPt[];
  branches: { pt: GridPt; fromDir: [number, number] }[];
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Extracts the longest clean spine path through a polyomino (covering 100% of cells
 * for I, L, Z, S, U, 2x2 shapes!) plus any T-branch cells for branched shapes.
 */
export function decomposePolyominoSpine(
  coords: GridPt[],
  preferredHeadIdx: number,
  preferredTailIdx: number
): PolyominoDecomposition {
  const n = coords.length;
  if (n <= 1) {
    return { spine: [...coords], branches: [] };
  }

  // Build 4-connected adjacency
  const adj: number[][] = Array.from({ length: n }, () => []);
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const dist = Math.abs(coords[i].c - coords[j].c) + Math.abs(coords[i].r - coords[j].r);
      if (dist === 1) {
        adj[i].push(j);
        adj[j].push(i);
      }
    }
  }

  let bestPath: number[] = [];
  let bestScore = -Infinity;

  const visited = new Uint8Array(n);
  const path: number[] = [];

  const dfs = (u: number) => {
    visited[u] = 1;
    path.push(u);

    // Score prefers: (1) maximum cells covered, (2) ending at preferredHeadIdx, (3) starting at preferredTailIdx, (4) fewer bends
    let bends = 0;
    for (let i = 1; i < path.length - 1; i++) {
      const a = coords[path[i - 1]];
      const b = coords[path[i]];
      const c = coords[path[i + 1]];
      if ((b.c - a.c) !== (c.c - b.c) || (b.r - a.r) !== (c.r - b.r)) {
        bends++;
      }
    }
    const startBonus = path[0] === preferredTailIdx ? 1.5 : adj[path[0]].length === 1 ? 0.6 : 0;
    const endBonus = path[path.length - 1] === preferredHeadIdx ? 2.0 : adj[path[path.length - 1]].length === 1 ? 0.8 : 0;
    const score = path.length * 100 + startBonus + endBonus - bends * 0.4;

    if (score > bestScore) {
      bestScore = score;
      bestPath = [...path];
    }

    for (const v of adj[u]) {
      if (!visited[v]) dfs(v);
    }

    path.pop();
    visited[u] = 0;
  };

  for (let start = 0; start < n; start++) {
    dfs(start);
  }

  const inSpine = new Set(bestPath);
  const branches: { pt: GridPt; fromDir: [number, number] }[] = [];
  for (let i = 0; i < n; i++) {
    if (inSpine.has(i)) continue;
    const pt = coords[i];
    const parentIdx = adj[i].find((nb) => inSpine.has(nb)) ?? adj[i][0] ?? 0;
    const parent = coords[parentIdx];
    const dx = pt.c - parent.c;
    const dz = pt.r - parent.r;
    const len = Math.hypot(dx, dz) || 1;
    branches.push({ pt, fromDir: [dx / len, dz / len] });
  }

  return {
    spine: bestPath.map((idx) => coords[idx]),
    branches,
  };
}

/**
 * Builds a C¹-continuous arc-length-parameterized spine LUT using straight segments
 * joined by exact circular 90° corner fillets (R = 0.465 > half-width → ZERO inner-corner pinching!).
 */
function buildRoundedSpineLUT(
  spine: GridPt[],
  tipExt: number,
  cornerR = 0.465,
  sampleCount = 256
): SpineLUT {
  type Seg =
    | { kind: 'line'; x0: number; z0: number; x1: number; z1: number; len: number }
    | {
        kind: 'arc';
        cx: number;
        cz: number;
        dInX: number;
        dInZ: number;
        dOutX: number;
        dOutZ: number;
        r: number;
        turnSign: number; // +1 or -1 for curvature sign
        len: number;
      };

  const segs: Seg[] = [];

  if (spine.length === 1) {
    // 1x1 compact bun oriented along +Z (head facing straight toward the viewer/camera!)
    const p = spine[0];
    segs.push({
      kind: 'line',
      x0: p.x,
      z0: p.z - tipExt,
      x1: p.x,
      z1: p.z + tipExt,
      len: tipExt * 2,
    });
  } else {
    // Build extended polyline start and end points
    const n = spine.length;
    const d0x = spine[1].x - spine[0].x;
    const d0z = spine[1].z - spine[0].z;
    const d0l = Math.hypot(d0x, d0z) || 1;
    const startX = spine[0].x - (d0x / d0l) * tipExt;
    const startZ = spine[0].z - (d0z / d0l) * tipExt;

    const dLx = spine[n - 1].x - spine[n - 2].x;
    const dLz = spine[n - 1].z - spine[n - 2].z;
    const dLl = Math.hypot(dLx, dLz) || 1;
    const endX = spine[n - 1].x + (dLx / dLl) * tipExt;
    const endZ = spine[n - 1].z + (dLz / dLl) * tipExt;

    let curX = startX;
    let curZ = startZ;

    for (let i = 1; i < n - 1; i++) {
      const prev = spine[i - 1];
      const curr = spine[i];
      const next = spine[i + 1];

      const inDx = curr.x - prev.x;
      const inDz = curr.z - prev.z;
      const inLen = Math.hypot(inDx, inDz) || 1;
      const dInX = inDx / inLen;
      const dInZ = inDz / inLen;

      const outDx = next.x - curr.x;
      const outDz = next.z - curr.z;
      const outLen = Math.hypot(outDx, outDz) || 1;
      const dOutX = outDx / outLen;
      const dOutZ = outDz / outLen;

      const dot = dInX * dOutX + dInZ * dOutZ;
      if (dot > 0.98) {
        // Straight continuation — no corner fillet needed
        continue;
      }

      // 90-degree corner: insert straight segment up to entry tangent A, then circular fillet arc A -> B!
      const r = Math.min(cornerR, inLen * 0.48, outLen * 0.48);
      const ax = curr.x - dInX * r;
      const az = curr.z - dInZ * r;
      const bx = curr.x + dOutX * r;
      const bz = curr.z + dOutZ * r;
      const cx = ax + dOutX * r;
      const cz = az + dOutZ * r;

      const lineLen = Math.hypot(ax - curX, az - curZ);
      if (lineLen > 1e-4) {
        segs.push({ kind: 'line', x0: curX, z0: curZ, x1: ax, z1: az, len: lineLen });
      }

      // Signed curvature relative to right vector R = (tz, -tx): R · dOut = dInZ * dOutX - dInX * dOutZ
      const turnSign = Math.sign(dInZ * dOutX - dInX * dOutZ) || 1;
      segs.push({
        kind: 'arc',
        cx,
        cz,
        dInX,
        dInZ,
        dOutX,
        dOutZ,
        r,
        turnSign,
        len: (Math.PI * 0.5) * r,
      });

      curX = bx;
      curZ = bz;
    }

    const finalLen = Math.hypot(endX - curX, endZ - curZ);
    if (finalLen > 1e-4) {
      segs.push({ kind: 'line', x0: curX, z0: curZ, x1: endX, z1: endZ, len: finalLen });
    }
  }

  let totalLen = 0;
  for (const s of segs) totalLen += s.len;

  const evalAtDist = (dist: number): SpineSample => {
    let rem = Math.max(0, Math.min(totalLen, dist));
    for (let i = 0; i < segs.length; i++) {
      const s = segs[i];
      if (rem <= s.len || i === segs.length - 1) {
        const u = s.len > 1e-6 ? Math.max(0, Math.min(1, rem / s.len)) : 0;
        if (s.kind === 'line') {
          const px = s.x0 + (s.x1 - s.x0) * u;
          const pz = s.z0 + (s.z1 - s.z0) * u;
          const tx = (s.x1 - s.x0) / (s.len || 1);
          const tz = (s.z1 - s.z0) / (s.len || 1);
          // Right-handed frame [R, U=(0,1,0), T]: R = U x T = (tz, 0, -tx)
          return { px, pz, tx, tz, rx: tz, rz: -tx, kappa: 0 };
        } else {
          const theta = u * Math.PI * 0.5;
          const cos = Math.cos(theta);
          const sin = Math.sin(theta);
          const px = s.cx + (-s.dOutX * cos + s.dInX * sin) * s.r;
          const pz = s.cz + (-s.dOutZ * cos + s.dInZ * sin) * s.r;
          const tx = s.dInX * cos + s.dOutX * sin;
          const tz = s.dInZ * cos + s.dOutZ * sin;
          const tl = Math.hypot(tx, tz) || 1;
          const utx = tx / tl;
          const utz = tz / tl;
          return { px, pz, tx: utx, tz: utz, rx: utz, rz: -utx, kappa: s.turnSign / s.r };
        }
      }
      rem -= s.len;
    }
    return { px: 0, pz: 0, tx: 0, tz: 1, rx: 1, rz: 0, kappa: 0 };
  };

  const samples: SpineSample[] = [];
  for (let i = 0; i < sampleCount; i++) {
    const f = i / (sampleCount - 1);
    samples.push(evalAtDist(f * totalLen));
  }
  return { samples, totalLen };
}

/**
 * Builds a C¹ smooth monotonic mapping from normalized model length s ∈ [0, 1]
 * to spine arc-length ∈ [0, totalLen] that LOCKS the front head (~28%) and rear butt (~16%)
 * near natural 1:1 proportions while elastically stretching/compressing the middle belly!
 */
function buildElasticArcTable(totalLen: number, naturalLen: number, bins = 256): Float32Array {
  const speeds = new Float32Array(bins);
  const wMid = new Float32Array(bins);
  let sumMid = 0;

  for (let i = 0; i < bins; i++) {
    const s = i / (bins - 1);
    // Smooth wide elastic torso plateau [0.12..0.68]: locks front head [0.73..1.0] & butt tip [0..0.06]
    // while distributing bend stretch broadly so mid-back markings/props stay plump & natural!
    const w = smoothstep(0.05, 0.14, s) * (1 - smoothstep(0.65, 0.74, s));
    wMid[i] = w;
    sumMid += w;
  }
  const avgMid = sumMid / bins;

  if (totalLen >= naturalLen) {
    // Stretch ONLY the elastic belly while keeping head & tail crisp 1:1!
    const extra = (totalLen - naturalLen) / Math.max(0.05, avgMid);
    for (let i = 0; i < bins; i++) {
      speeds[i] = naturalLen + extra * wMid[i];
    }
  } else {
    // Short piece (e.g. 1x1 bun): gently tuck the belly tighter while keeping head plump & cute!
    const shrinkRatio = totalLen / Math.max(0.1, naturalLen);
    for (let i = 0; i < bins; i++) {
      const bellyFactor = Math.max(0.18, shrinkRatio * 0.55);
      const endFactor = Math.max(0.55, Math.min(1.0, shrinkRatio * 1.25));
      speeds[i] = endFactor * (1 - wMid[i]) + bellyFactor * wMid[i];
    }
  }

  const arc = new Float32Array(bins);
  let acc = 0;
  for (let i = 1; i < bins; i++) {
    acc += (speeds[i - 1] + speeds[i]) * 0.5;
    arc[i] = acc;
  }
  const scale = acc > 1e-6 ? totalLen / acc : 1;
  for (let i = 0; i < bins; i++) {
    arc[i] *= scale;
  }
  return arc;
}

/**
 * Clones a source 3D model and smoothly bends every mesh vertex + normal + tangent
 * along the given polyomino spine! Fast Float32Array LUT math (~10-15ms even on 400k-vert Meshy GLBs!).
 */
export function buildBentPolyominoModel(
  sourceModel: THREE.Object3D,
  coords: GridPt[],
  preferredHeadIdx: number,
  preferredTailIdx: number,
  options: {
    rotDeg: number;
    userScale: number;
    coatTintHex?: number;
  }
): THREE.Group {
  const group = new THREE.Group();
  const { spine, branches } = decomposePolyominoSpine(coords, preferredHeadIdx, preferredTailIdx);

  // Measure source model bounds in its own root space
  sourceModel.updateMatrixWorld(true);
  const srcBox = new THREE.Box3().setFromObject(sourceModel);
  const srcSize = new THREE.Vector3();
  const srcCenter = new THREE.Vector3();
  srcBox.getSize(srcSize);
  srcBox.getCenter(srcCenter);

  // Auto-detect longest horizontal axis so both Z-long and X-long Meshy sausages bend cleanly!
  const autoYaw = srcSize.x > srcSize.z * 1.08 ? -Math.PI / 2 : 0;
  const canonYaw = autoYaw + THREE.MathUtils.degToRad(options.rotDeg);
  const canonQuat = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), canonYaw);
  const canonMat = new THREE.Matrix4().makeRotationFromQuaternion(canonQuat);

  // Compute canonical post-rotation bounding box (Z = spine length, X = width, Y = height)
  const corners = [
    new THREE.Vector3(srcBox.min.x, srcBox.min.y, srcBox.min.z),
    new THREE.Vector3(srcBox.max.x, srcBox.min.y, srcBox.min.z),
    new THREE.Vector3(srcBox.min.x, srcBox.max.y, srcBox.min.z),
    new THREE.Vector3(srcBox.max.x, srcBox.max.y, srcBox.min.z),
    new THREE.Vector3(srcBox.min.x, srcBox.min.y, srcBox.max.z),
    new THREE.Vector3(srcBox.max.x, srcBox.min.y, srcBox.max.z),
    new THREE.Vector3(srcBox.min.x, srcBox.max.y, srcBox.max.z),
    new THREE.Vector3(srcBox.max.x, srcBox.max.y, srcBox.max.z),
  ];
  let cMinX = Infinity, cMaxX = -Infinity;
  let cMinY = Infinity, cMaxY = -Infinity;
  let cMinZ = Infinity, cMaxZ = -Infinity;
  for (const c of corners) {
    c.sub(srcCenter).applyMatrix4(canonMat);
    if (c.x < cMinX) cMinX = c.x;
    if (c.x > cMaxX) cMaxX = c.x;
    if (c.y < cMinY) cMinY = c.y;
    if (c.y > cMaxY) cMaxY = c.y;
    if (c.z < cMinZ) cMinZ = c.z;
    if (c.z > cMaxZ) cMaxZ = c.z;
  }

  const rawWidth = Math.max(0.001, cMaxX - cMinX);
  const rawLen = Math.max(0.001, cMaxZ - cMinZ);
  const targetWidth = Math.min(0.95, 0.88 * options.userScale);
  const crossScale = targetWidth / rawWidth;
  const naturalLen = rawLen * crossScale;

  // Build bent mesh along a given spine
  const createBentInstance = (instSpine: GridPt[], tipExt: number, widthScaleMult = 1.0): THREE.Group => {
    const lut = buildRoundedSpineLUT(instSpine, tipExt, 0.465, 256);
    const arcTable = buildElasticArcTable(lut.totalLen, naturalLen * widthScaleMult, 256);
    const nSamples = lut.samples.length;
    const invTotalLen = lut.totalLen > 1e-6 ? (nSamples - 1) / lut.totalLen : 0;
    const effCross = crossScale * widthScaleMult;
    const invRawLen = 1 / rawLen;

    const instRoot = new THREE.Group();
    const rootInv = new THREE.Matrix4().copy(sourceModel.matrixWorld).invert();
    const tmpMat = new THREE.Matrix4();
    const tmpNormalMat = new THREE.Matrix3();
    const v = new THREE.Vector3();
    const vn = new THREE.Vector3();

    sourceModel.traverse((child) => {
      if (!(child as THREE.Mesh).isMesh) return;
      const srcMesh = child as THREE.Mesh;
      const geo = srcMesh.geometry.clone();

      // Transform from mesh-local space -> sourceModel-centered canonical space
      tmpMat.copy(rootInv).multiply(srcMesh.matrixWorld);
      const centerShift = new THREE.Matrix4().makeTranslation(-srcCenter.x, -srcCenter.y, -srcCenter.z);
      tmpMat.premultiply(centerShift);
      tmpMat.premultiply(canonMat);
      tmpNormalMat.getNormalMatrix(tmpMat);

      const posAttr = geo.getAttribute('position') as THREE.BufferAttribute;
      const normAttr = geo.getAttribute('normal') as THREE.BufferAttribute | undefined;
      const tanAttr = geo.getAttribute('tangent') as THREE.BufferAttribute | undefined;

      const count = posAttr.count;
      const posArr = posAttr.array as Float32Array;
      const normArr = normAttr ? (normAttr.array as Float32Array) : null;
      const tanArr = tanAttr ? (tanAttr.array as Float32Array) : null;

      for (let i = 0; i < count; i++) {
        const i3 = i * 3;
        v.set(posArr[i3], posArr[i3 + 1], posArr[i3 + 2]).applyMatrix4(tmpMat);

        // Normalized spine coordinate s ∈ [0, 1] (0 = tail, 1 = head)
        const s = Math.max(0, Math.min(1, (v.z - cMinZ) * invRawLen));
        const fBin = s * 255;
        const b0 = fBin | 0;
        const b1 = b0 < 255 ? b0 + 1 : 255;
        const bf = fBin - b0;
        const arc = arcTable[b0] + (arcTable[b1] - arcTable[b0]) * bf;

        // Sample spine LUT frame at arc-length
        const fLut = Math.max(0, Math.min(nSamples - 1, arc * invTotalLen));
        const l0 = fLut | 0;
        const l1 = l0 < nSamples - 1 ? l0 + 1 : nSamples - 1;
        const lf = fLut - l0;
        const s0 = lut.samples[l0];
        const s1 = lut.samples[l1];

        const px = s0.px + (s1.px - s0.px) * lf;
        const pz = s0.pz + (s1.pz - s0.pz) * lf;
        let tx = s0.tx + (s1.tx - s0.tx) * lf;
        let tz = s0.tz + (s1.tz - s0.tz) * lf;
        const tl = Math.hypot(tx, tz) || 1;
        tx /= tl;
        tz /= tl;
        const rx = tz;
        const rz = -tx;
        const kappa = s0.kappa + (s1.kappa - s0.kappa) * lf;

        // Lateral & vertical coordinates with soft inner-corner fold guard so 90° elbows never pinch!
        let lat = v.x * effCross;
        if (Math.abs(kappa) > 0.01) {
          const maxInner = 0.92 / Math.abs(kappa);
          if (kappa > 0 && lat > maxInner) {
            lat = maxInner + Math.tanh((lat - maxInner) * 2) * 0.03;
          } else if (kappa < 0 && lat < -maxInner) {
            lat = -maxInner - Math.tanh((-lat - maxInner) * 2) * 0.03;
          }
        }
        const y = (v.y - cMinY) * effCross + 0.035;

        posArr[i3] = px + lat * rx;
        posArr[i3 + 1] = y;
        posArr[i3 + 2] = pz + lat * rz;

        // Rotate original smooth normals by local curve frame [R, U, T] (fast & keeps crisp PBR shading!)
        if (normArr) {
          vn.set(normArr[i3], normArr[i3 + 1], normArr[i3 + 2]).applyMatrix3(tmpNormalMat).normalize();
          const nnx = vn.x * rx + vn.z * tx;
          const nny = vn.y;
          const nnz = vn.x * rz + vn.z * tz;
          const nl = Math.hypot(nnx, nny, nnz) || 1;
          normArr[i3] = nnx / nl;
          normArr[i3 + 1] = nny / nl;
          normArr[i3 + 2] = nnz / nl;
        }

        if (tanArr) {
          const i4 = i * 4;
          vn.set(tanArr[i4], tanArr[i4 + 1], tanArr[i4 + 2]).applyMatrix3(tmpNormalMat).normalize();
          const tnx = vn.x * rx + vn.z * tx;
          const tny = vn.y;
          const tnz = vn.x * rz + vn.z * tz;
          const tl2 = Math.hypot(tnx, tny, tnz) || 1;
          tanArr[i4] = tnx / tl2;
          tanArr[i4 + 1] = tny / tl2;
          tanArr[i4 + 2] = tnz / tl2;
        }
      }

      posAttr.needsUpdate = true;
      if (normAttr) normAttr.needsUpdate = true;
      if (tanAttr) tanAttr.needsUpdate = true;
      geo.computeBoundingBox();
      geo.computeBoundingSphere();

      // Share textures while allowing subtle natural per-piece coat tint so packed pieces stay readable!
      const applyTint = (m: THREE.Material): THREE.Material => {
        if (!options.coatTintHex || options.coatTintHex === 0xffffff) return m;
        const cloned = m.clone();
        const std = cloned as THREE.MeshStandardMaterial;
        if (std.color) {
          std.color.multiply(new THREE.Color(options.coatTintHex));
        }
        return cloned;
      };

      const mat = Array.isArray(srcMesh.material)
        ? srcMesh.material.map(applyTint)
        : applyTint(srcMesh.material);

      const bentMesh = new THREE.Mesh(geo, mat);
      bentMesh.userData.isBentClone = true;
      bentMesh.castShadow = true;
      bentMesh.receiveShadow = true;
      instRoot.add(bentMesh);
    });

    return instRoot;
  };

  // 1. Primary bent sausage along the main polyomino spine!
  const mainTipExt = spine.length === 1 ? 0.46 : 0.45;
  group.add(createBentInstance(spine, mainTipExt, 1.0));

  // 2. For branched T-shapes: nestle a cute baby-bun version of the same GLB cleanly into each branch cell!
  for (const br of branches) {
    const baby = createBentInstance([br.pt], 0.44, 0.92);
    // Align baby's head (+Z) outward along the branch direction!
    const brYaw = Math.atan2(br.fromDir[0], br.fromDir[1]);
    baby.position.set(br.pt.x, 0, br.pt.z);
    baby.traverse((c) => {
      if ((c as THREE.Mesh).isMesh) {
        (c as THREE.Mesh).geometry.translate(-br.pt.x, 0, -br.pt.z);
      }
    });
    baby.rotation.y = brYaw;
    group.add(baby);
  }

  return group;
}
