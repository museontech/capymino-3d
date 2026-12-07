import * as THREE from 'three';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js';

const gltfLoader = new GLTFLoader();
const fbxLoader = new FBXLoader();
const objLoader = new OBJLoader();
const cachedUrlModels = new Map<string, THREE.Object3D>();

export async function loadCustom3DUrl(url: string): Promise<THREE.Object3D> {
  const hit = cachedUrlModels.get(url);
  if (hit) return hit;
  const gltf = await gltfLoader.loadAsync(url);
  const polished = polishImportedModel(gltf.scene);
  cachedUrlModels.set(url, polished);
  return polished;
}

/** Detects whether a 3D model is an elongated horizontal sausage/loaf ideal for spline Bend Fit! */
export function isElongatedLoafModel(model: THREE.Object3D): boolean {
  const box = new THREE.Box3().setFromObject(model);
  const sz = new THREE.Vector3();
  box.getSize(sz);
  const longH = Math.max(sz.x, sz.z);
  const shortH = Math.max(0.001, Math.min(sz.x, sz.z));
  return longH / shortH >= 1.42;
}

export type Sample3DKind = 'duck' | 'shiba' | 'panda' | 'alien';

export interface CustomPlushSwatch {
  body: number;
  belly: number;
  scarf: number;
  cushion: number;
}

const DEFAULT_SCARVES = [0xff758f, 0x52b788, 0x4ea8de, 0xfbbf24, 0xb388eb];
const DEFAULT_CUSHIONS = [0xffcad4, 0xb7e4c7, 0xfde68a, 0xbfdbfe, 0xddd6fe];

function polishImportedModel(root: THREE.Object3D): THREE.Object3D {
  root.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) {
      const mesh = child as THREE.Mesh;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      mats.forEach((m) => {
        if (!m) return;
        const std = m as THREE.MeshStandardMaterial;
        if (std.map) {
          std.map.colorSpace = THREE.SRGBColorSpace;
        }
        // Keep imported PBR materials vibrant and never overly dark/chrome
        if (typeof std.metalness === 'number' && std.metalness > 0.65 && !std.metalnessMap) {
          std.metalness = 0.22;
        }
        if (typeof std.roughness === 'number' && std.roughness < 0.22) {
          std.roughness = 0.32;
        }
        if ('envMapIntensity' in std) {
          std.envMapIntensity = 1.05;
        }
        std.needsUpdate = true;
      });
    }
  });
  return root;
}

/**
 * Samples the true dominant color from an uploaded 3D model (supports both textured GLB/FBX
 * diffuse maps and solid PBR materials!) and creates 5 harmonious plush variants so all pieces
 * look cohesive yet effortlessly distinguishable when packed on the grid.
 */
export function extractModelSwatches(model: THREE.Object3D): CustomPlushSwatch[] {
  const preset = model.userData?.plushSwatches as CustomPlushSwatch[] | undefined;
  if (preset && preset.length > 0) return preset;

  const sampled: THREE.Color[] = [];
  model.traverse((child) => {
    if (!(child as THREE.Mesh).isMesh) return;
    const mats = Array.isArray((child as THREE.Mesh).material)
      ? ((child as THREE.Mesh).material as THREE.Material[])
      : [(child as THREE.Mesh).material as THREE.Material];

    for (const m of mats) {
      if (!m) continue;
      const std = m as THREE.MeshStandardMaterial;
      // 1) Try sampling dominant color from diffuse texture map (very common in Meshy GLBs!)
      if (std.map && std.map.image) {
        try {
          const img = std.map.image as CanvasImageSource;
          const c = document.createElement('canvas');
          c.width = 16;
          c.height = 16;
          const ctx = c.getContext('2d');
          if (ctx) {
            ctx.drawImage(img, 0, 0, 16, 16);
            const data = ctx.getImageData(0, 0, 16, 16).data;
            let rSum = 0;
            let gSum = 0;
            let bSum = 0;
            let wSum = 0;
            for (let i = 0; i < data.length; i += 4) {
              if (data[i + 3] < 120) continue;
              const r = data[i];
              const g = data[i + 1];
              const b = data[i + 2];
              const max = Math.max(r, g, b);
              const min = Math.min(r, g, b);
              const sat = max > 0 ? (max - min) / max : 0;
              const lum = (r + g + b) / 3;
              if (lum < 25) continue;
              const w = 0.35 + sat * 1.8;
              rSum += r * w;
              gSum += g * w;
              bSum += b * w;
              wSum += w;
            }
            if (wSum > 0) {
              sampled.push(new THREE.Color(rSum / (wSum * 255), gSum / (wSum * 255), bSum / (wSum * 255)));
            }
          }
        } catch {
          // Ignore non-drawable/compressed image textures
        }
      }
      // 2) Fallback to non-white / non-black solid material color
      if (std.color) {
        const hsl = { h: 0, s: 0, l: 0 };
        std.color.getHSL(hsl);
        if (hsl.l > 0.14 && (hsl.s > 0.12 || hsl.l < 0.92)) {
          sampled.push(std.color.clone());
        }
      }
    }
  });

  // Pick a pleasant vibrant base color from samples (or cozy caramel-gold fallback)
  let base = new THREE.Color(0xf2be7e);
  if (sampled.length > 0) {
    let best = sampled[0];
    let bestScore = -1;
    for (const c of sampled) {
      const hsl = { h: 0, s: 0, l: 0 };
      c.getHSL(hsl);
      const score = hsl.s * 1.4 + (1 - Math.abs(hsl.l - 0.58));
      if (score > bestScore) {
        bestScore = score;
        best = c;
      }
    }
    base = best.clone();
  }

  // Generate 5 harmonious tonal variants around the model's true palette!
  const shifts: [number, number, number][] = [
    [0.0, 0.0, 0.0],
    [0.025, -0.06, 0.09],
    [-0.025, 0.04, -0.07],
    [0.05, -0.1, 0.14],
    [-0.04, 0.05, -0.13],
  ];

  return shifts.map(([dh, ds, dl], idx) => {
    const hsl = { h: 0, s: 0, l: 0 };
    base.getHSL(hsl);
    const bodyCol = new THREE.Color().setHSL(
      (hsl.h + dh + 1) % 1,
      THREE.MathUtils.clamp(hsl.s + ds, 0.16, 0.78),
      THREE.MathUtils.clamp(hsl.l + dl, 0.34, 0.82)
    );
    const bellyCol = bodyCol.clone().lerp(new THREE.Color(0xfffaf2), 0.52);
    return {
      body: bodyCol.getHex(),
      belly: bellyCol.getHex(),
      scarf: DEFAULT_SCARVES[idx % DEFAULT_SCARVES.length],
      cushion: DEFAULT_CUSHIONS[idx % DEFAULT_CUSHIONS.length],
    };
  });
}

export async function loadCustom3DFile(file: File): Promise<THREE.Object3D> {
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  const url = URL.createObjectURL(file);
  try {
    if (ext === 'glb' || ext === 'gltf') {
      const gltf = await gltfLoader.loadAsync(url);
      return polishImportedModel(gltf.scene);
    }
    if (ext === 'fbx') {
      const fbx = await fbxLoader.loadAsync(url);
      return polishImportedModel(fbx);
    }
    if (ext === 'obj') {
      const obj = await objLoader.loadAsync(url);
      obj.traverse((child) => {
        if ((child as THREE.Mesh).isMesh && !(child as THREE.Mesh).material) {
          (child as THREE.Mesh).material = new THREE.MeshStandardMaterial({
            color: 0xffc87a,
            roughness: 0.45,
          });
        }
      });
      return polishImportedModel(obj);
    }
    throw new Error('Supported formats: .glb, .gltf, .fbx, .obj');
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * Helper to add a kawaii glossy eye with twin star-catchlights facing +Z (glTF standard front!).
 */
function addKawaiiEye(parent: THREE.Object3D, x: number, y: number, z: number, r = 0.072) {
  const eyeMat = new THREE.MeshStandardMaterial({ color: 0x18151d, roughness: 0.08, metalness: 0.08 });
  const glintMat = new THREE.MeshBasicMaterial({ color: 0xffffff });

  const eye = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 12), eyeMat);
  eye.scale.set(1.0, 1.08, 0.72);
  eye.position.set(x, y, z);
  parent.add(eye);

  const g1 = new THREE.Mesh(new THREE.SphereGeometry(r * 0.36, 10, 8), glintMat);
  g1.position.set(x - r * 0.28, y + r * 0.32, z + r * 0.56);
  parent.add(g1);

  const g2 = new THREE.Mesh(new THREE.SphereGeometry(r * 0.19, 8, 8), glintMat);
  g2.position.set(x + r * 0.25, y - r * 0.24, z + r * 0.62);
  parent.add(g2);
}

/**
 * Handcrafted Pop-Mart / vinyl toy grade 1-click 3D characters (ALL facing +Z, +Y up — exact glTF standard!)
 * Designed to look super cute both up-close in 3D AND from our cozy overhead tabletop camera.
 */
export function buildSampleCustom3D(kind: Sample3DKind): THREE.Object3D {
  const g = new THREE.Group();
  const cheekMat = new THREE.MeshBasicMaterial({ color: 0xff85a1, transparent: true, opacity: 0.78 });

  if (kind === 'duck') {
    // 🐥 Bath Duck: plump glossy canary toy duck with coral beak, rosy cheeks, wings & soap-bubble crown!
    const yMat = new THREE.MeshStandardMaterial({ color: 0xffd43b, roughness: 0.24, metalness: 0.04 });
    const bellyMat = new THREE.MeshStandardMaterial({ color: 0xfff3b0, roughness: 0.34 });
    const beakMat = new THREE.MeshStandardMaterial({ color: 0xff7b29, roughness: 0.28 });
    const bubbleMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.14,
      metalness: 0.05,
      transparent: true,
      opacity: 0.92,
    });

    // Plump lower body
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.38, 22, 18), yMat);
    body.scale.set(1.05, 0.78, 1.06);
    body.position.set(0, 0.28, -0.02);
    g.add(body);

    const chest = new THREE.Mesh(new THREE.SphereGeometry(0.26, 16, 14), bellyMat);
    chest.scale.set(1.0, 0.85, 0.7);
    chest.position.set(0, 0.28, 0.22);
    g.add(chest);

    // Big chubby vinyl head
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.38, 24, 20), yMat);
    head.scale.set(1.08, 0.96, 1.0);
    head.position.set(0, 0.72, 0.02);
    g.add(head);

    // Wide cheerful coral-orange duckbill facing +Z!
    const beakTop = new THREE.Mesh(new THREE.SphereGeometry(0.16, 16, 12), beakMat);
    beakTop.scale.set(1.38, 0.52, 1.08);
    beakTop.position.set(0, 0.68, 0.37);
    g.add(beakTop);

    const beakBot = new THREE.Mesh(new THREE.SphereGeometry(0.125, 14, 10), beakMat);
    beakBot.scale.set(1.22, 0.36, 0.92);
    beakBot.position.set(0, 0.62, 0.35);
    g.add(beakBot);

    // Kawaii sparkling eyes + rosy cheeks (+Z front!)
    for (const sx of [-1, 1]) {
      addKawaiiEye(g, sx * 0.17, 0.79, 0.33, 0.068);
      const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.078, 12, 10), cheekMat);
      cheek.scale.set(1.25, 0.7, 0.45);
      cheek.position.set(sx * 0.26, 0.67, 0.3);
      g.add(cheek);

      // Cute folded wings on sides
      const wing = new THREE.Mesh(new THREE.SphereGeometry(0.18, 14, 12), yMat);
      wing.scale.set(0.45, 0.72, 1.15);
      wing.position.set(sx * 0.37, 0.34, 0.0);
      wing.rotation.z = sx * -0.22;
      g.add(wing);
    }

    // Adorable frothy soap-bubble tuft on top of head!
    const b1 = new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 12), bubbleMat);
    b1.position.set(-0.04, 1.11, 0.04);
    g.add(b1);
    const b2 = new THREE.Mesh(new THREE.SphereGeometry(0.082, 12, 10), bubbleMat);
    b2.position.set(0.08, 1.08, 0.06);
    g.add(b2);
    const b3 = new THREE.Mesh(new THREE.SphereGeometry(0.068, 12, 10), bubbleMat);
    b3.position.set(-0.11, 1.05, -0.02);
    g.add(b3);

    g.userData.plushSwatches = [
      { body: 0xffd43b, belly: 0xfff3b0, scarf: 0xff7b29, cushion: 0xfde68a },
      { body: 0xffe270, belly: 0xfff8d6, scarf: 0x4ea8de, cushion: 0xbfdbfe },
      { body: 0xffbf47, belly: 0xffe9bd, scarf: 0xff6b8b, cushion: 0xffcad4 },
      { body: 0xffe985, belly: 0xffffff, scarf: 0x52b788, cushion: 0xb7e4c7 },
      { body: 0xf6c945, belly: 0xfff0ba, scarf: 0xb388eb, cushion: 0xddd6fe },
    ];
  } else if (kind === 'shiba') {
    // 🐕 Mochi Shiba: fluffy honey shiba with cream cheek-fluff mask, maro eyebrows, pink tongue blep & red bandana + gold bell!
    const furMat = new THREE.MeshStandardMaterial({ color: 0xe69f4e, roughness: 0.56 });
    const creamMat = new THREE.MeshStandardMaterial({ color: 0xfff8ec, roughness: 0.62 });
    const earInnerMat = new THREE.MeshStandardMaterial({ color: 0xffb5a7, roughness: 0.58 });
    const noseMat = new THREE.MeshStandardMaterial({ color: 0x261d18, roughness: 0.18 });
    const bandanaMat = new THREE.MeshStandardMaterial({ color: 0xe63946, roughness: 0.45 });
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xffcb3d, roughness: 0.22, metalness: 0.45 });
    const tongueMat = new THREE.MeshStandardMaterial({ color: 0xff758f, roughness: 0.3 });

    // Plump loaf torso
    const torso = new THREE.Mesh(new THREE.SphereGeometry(0.35, 22, 16), furMat);
    torso.scale.set(1.04, 0.78, 0.96);
    torso.position.set(0, 0.26, -0.02);
    g.add(torso);
    const belly = new THREE.Mesh(new THREE.SphereGeometry(0.26, 16, 14), creamMat);
    belly.scale.set(0.95, 0.85, 0.7);
    belly.position.set(0, 0.26, 0.19);
    g.add(belly);

    // Big fluffy chubby shiba head
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.41, 24, 20), furMat);
    head.scale.set(1.12, 0.94, 0.96);
    head.position.set(0, 0.71, 0.02);
    g.add(head);

    // Cream cheek-fluff & muzzle mask (+Z)
    for (const sx of [-1, 1]) {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(0.22, 16, 14), creamMat);
      puff.scale.set(1.12, 0.85, 0.82);
      puff.position.set(sx * 0.19, 0.62, 0.24);
      g.add(puff);
    }
    const snout = new THREE.Mesh(new THREE.SphereGeometry(0.16, 16, 12), creamMat);
    snout.scale.set(1.18, 0.85, 1.05);
    snout.position.set(0, 0.63, 0.34);
    g.add(snout);

    // Shiny button nose + cute tiny pink tongue blep!
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.056, 12, 10), noseMat);
    nose.scale.set(1.25, 0.85, 0.9);
    nose.position.set(0, 0.67, 0.47);
    g.add(nose);

    const tongue = new THREE.Mesh(new THREE.SphereGeometry(0.052, 12, 10), tongueMat);
    tongue.scale.set(0.95, 1.15, 0.55);
    tongue.position.set(0, 0.57, 0.45);
    g.add(tongue);

    // Pointy shiba ears, sparkling eyes, iconic cream "maro" eyebrow dots & rosy cheeks!
    for (const sx of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.145, 0.28, 12), furMat);
      ear.position.set(sx * 0.28, 1.04, 0.02);
      ear.rotation.z = sx * -0.34;
      ear.rotation.x = 0.12;
      g.add(ear);

      const earIn = new THREE.Mesh(new THREE.ConeGeometry(0.088, 0.19, 10), earInnerMat);
      earIn.position.set(sx * 0.275, 1.03, 0.075);
      earIn.rotation.z = sx * -0.34;
      earIn.rotation.x = 0.12;
      g.add(earIn);

      addKawaiiEye(g, sx * 0.175, 0.76, 0.35, 0.064);

      // Iconic shiba maro eyebrow dot!
      const brow = new THREE.Mesh(new THREE.SphereGeometry(0.042, 10, 8), creamMat);
      brow.scale.set(1.2, 0.85, 0.6);
      brow.position.set(sx * 0.15, 0.87, 0.34);
      g.add(brow);

      const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.072, 10, 8), cheekMat);
      cheek.scale.set(1.25, 0.72, 0.45);
      cheek.position.set(sx * 0.29, 0.65, 0.3);
      g.add(cheek);

      // Stubby little front paws!
      const paw = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 10), creamMat);
      paw.scale.set(0.95, 0.68, 1.15);
      paw.position.set(sx * 0.19, 0.14, 0.25);
      g.add(paw);
    }

    // Crimson bandana collar + shiny golden bell!
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.055, 10, 22), bandanaMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.set(0, 0.41, 0.02);
    g.add(collar);
    const bell = new THREE.Mesh(new THREE.SphereGeometry(0.072, 14, 12), goldMat);
    bell.position.set(0, 0.37, 0.32);
    g.add(bell);

    g.userData.plushSwatches = [
      { body: 0xe69f4e, belly: 0xfff8ec, scarf: 0xe63946, cushion: 0xfde68a },
      { body: 0xf1bc7c, belly: 0xfffaf2, scarf: 0x3a86ff, cushion: 0xbfdbfe },
      { body: 0xd88c42, belly: 0xfff3de, scarf: 0x52b788, cushion: 0xb7e4c7 },
      { body: 0xebae6a, belly: 0xfff7e6, scarf: 0xff6b8b, cushion: 0xffcad4 },
      { body: 0xf4cfa0, belly: 0xffffff, scarf: 0xb388eb, cushion: 0xddd6fe },
    ];
  } else if (kind === 'panda') {
    // 🐼 Bamboo Panda: snow-white mochi panda with charcoal ears/eye-patches, rosy cheeks & fresh bamboo sprout!
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xfffdf9, roughness: 0.56 });
    const blackMat = new THREE.MeshStandardMaterial({ color: 0x2a262b, roughness: 0.46 });
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x4ead5b, roughness: 0.34 });

    // Plump white body with charcoal shoulder band
    const torso = new THREE.Mesh(new THREE.SphereGeometry(0.36, 22, 16), whiteMat);
    torso.scale.set(1.06, 0.8, 0.96);
    torso.position.set(0, 0.27, -0.02);
    g.add(torso);

    const band = new THREE.Mesh(new THREE.TorusGeometry(0.29, 0.072, 10, 22), blackMat);
    band.rotation.x = Math.PI / 2;
    band.position.set(0, 0.38, 0.0);
    g.add(band);

    // Chubby round panda head
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.42, 24, 20), whiteMat);
    head.scale.set(1.12, 0.95, 0.96);
    head.position.set(0, 0.72, 0.02);
    g.add(head);

    // Iconic charcoal round ears, tilted eye patches, sparkling eyes, rosy cheeks & black paws!
    for (const sx of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.145, 16, 14), blackMat);
      ear.scale.set(1.0, 1.0, 0.72);
      ear.position.set(sx * 0.33, 1.03, 0.0);
      g.add(ear);

      // Soft angled panda eye patch
      const patch = new THREE.Mesh(new THREE.SphereGeometry(0.125, 16, 14), blackMat);
      patch.scale.set(1.05, 1.25, 0.42);
      patch.position.set(sx * 0.175, 0.75, 0.34);
      patch.rotation.z = sx * -0.28;
      g.add(patch);

      addKawaiiEye(g, sx * 0.165, 0.76, 0.38, 0.056);

      const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.078, 12, 10), cheekMat);
      cheek.scale.set(1.25, 0.72, 0.42);
      cheek.position.set(sx * 0.29, 0.62, 0.31);
      g.add(cheek);

      const paw = new THREE.Mesh(new THREE.SphereGeometry(0.1, 14, 12), blackMat);
      paw.scale.set(1.0, 0.72, 1.15);
      paw.position.set(sx * 0.23, 0.2, 0.26);
      g.add(paw);
    }

    // Cute glossy black button nose
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.06, 12, 10), blackMat);
    nose.scale.set(1.32, 0.85, 0.85);
    nose.position.set(0, 0.65, 0.42);
    g.add(nose);

    // Fresh glossy green bamboo sprout popping out top of head!
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.028, 0.16, 8), leafMat);
    stem.position.set(0, 1.15, 0.02);
    g.add(stem);
    for (const sx of [-1, 1]) {
      const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 10), leafMat);
      leaf.scale.set(1.45, 0.36, 0.78);
      leaf.position.set(sx * 0.095, 1.22, 0.03);
      leaf.rotation.z = sx * -0.35;
      g.add(leaf);
    }

    g.userData.plushSwatches = [
      { body: 0xfffdf9, belly: 0x2a262b, scarf: 0x52b788, cushion: 0xb7e4c7 },
      { body: 0xf5efe6, belly: 0x3b3438, scarf: 0xff758f, cushion: 0xffcad4 },
      { body: 0xedf6ed, belly: 0x2a262b, scarf: 0xffbe0b, cushion: 0xfde68a },
      { body: 0xedf3fb, belly: 0x2a262b, scarf: 0x4ea8de, cushion: 0xbfdbfe },
      { body: 0xfff0ea, belly: 0x42383a, scarf: 0xb388eb, cushion: 0xddd6fe },
    ];
  } else {
    // 👽 Toy Alien: Pixar-inspired glossy mint 3-eyed space buddy with glowing golden antenna, pointy ears & star suit!
    const greenMat = new THREE.MeshStandardMaterial({ color: 0x74e86a, roughness: 0.24, metalness: 0.05 });
    const suitMat = new THREE.MeshStandardMaterial({ color: 0x3b6ef5, roughness: 0.38 });
    const collarMat = new THREE.MeshStandardMaterial({ color: 0x8b5cf6, roughness: 0.38 });
    const orbMat = new THREE.MeshStandardMaterial({
      color: 0xffe066,
      emissive: 0xff9f1c,
      emissiveIntensity: 0.42,
      roughness: 0.2,
    });
    const whiteMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const pupilMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.08 });

    // Space-suit torso + purple collar
    const torso = new THREE.Mesh(new THREE.SphereGeometry(0.34, 20, 16), suitMat);
    torso.scale.set(1.04, 0.76, 0.94);
    torso.position.set(0, 0.25, 0);
    g.add(torso);
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.058, 10, 22), collarMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.set(0, 0.4, 0.02);
    g.add(collar);

    // Big glossy mint-green dome head
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.41, 24, 20), greenMat);
    head.scale.set(1.16, 0.9, 0.95);
    head.position.set(0, 0.72, 0.02);
    g.add(head);

    // Pointy alien ears on sides
    for (const sx of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.28, 10), greenMat);
      ear.position.set(sx * 0.46, 0.76, 0.0);
      ear.rotation.z = sx * -1.18;
      g.add(ear);

      const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), cheekMat);
      cheek.scale.set(1.2, 0.7, 0.42);
      cheek.position.set(sx * 0.3, 0.62, 0.31);
      g.add(cheek);
    }

    // Three big bright glossy Toy-Story eyes clearly facing +Z!
    for (const [ex, ey] of [
      [-0.175, 0.77],
      [0, 0.84],
      [0.175, 0.77],
    ]) {
      const sclera = new THREE.Mesh(new THREE.SphereGeometry(0.095, 16, 14), whiteMat);
      sclera.scale.set(1.0, 1.0, 0.65);
      sclera.position.set(ex, ey, 0.35);
      g.add(sclera);

      const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.05, 12, 10), pupilMat);
      pupil.scale.set(1.0, 1.0, 0.65);
      pupil.position.set(ex, ey, 0.4);
      g.add(pupil);

      const glint = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 8), whiteMat);
      glint.position.set(ex - 0.018, ey + 0.022, 0.435);
      g.add(glint);
    }

    // Happy curved little smile on +Z
    const smile = new THREE.Mesh(
      new THREE.TorusGeometry(0.09, 0.022, 8, 16, Math.PI),
      new THREE.MeshBasicMaterial({ color: 0x1b4332 })
    );
    smile.rotation.z = Math.PI;
    smile.position.set(0, 0.63, 0.37);
    g.add(smile);

    // Bouncy antenna + glowing golden star-orb
    const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.036, 0.24, 8), greenMat);
    ant.position.set(0, 1.14, 0.02);
    g.add(ant);
    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.09, 14, 12), orbMat);
    orb.position.set(0, 1.29, 0.02);
    g.add(orb);

    g.userData.plushSwatches = [
      { body: 0x74e86a, belly: 0xc9f9c3, scarf: 0x8b5cf6, cushion: 0xb7e4c7 },
      { body: 0x5cd67d, belly: 0xd8f9e0, scarf: 0x3b6ef5, cushion: 0xbfdbfe },
      { body: 0x8ee654, belly: 0xe9ffc2, scarf: 0xff758f, cushion: 0xfde68a },
      { body: 0x56d8b5, belly: 0xdbfafa, scarf: 0xffbe0b, cushion: 0xffcad4 },
      { body: 0x7be090, belly: 0xe6ffeb, scarf: 0xb388eb, cushion: 0xddd6fe },
    ];
  }

  return polishImportedModel(g);
}
