import * as THREE from 'three';
import { AnimalTheme } from './types';

export interface RoomDecorRig {
  group: THREE.Group;
  update: (time: number) => void;
}

/**
 * Rounded-corner plush woven rug with real 3D cream yarn tassels on left & right sides!
 */
export function buildWovenRugWithTassels(
  width: number,
  height: number,
  rugTex: THREE.CanvasTexture,
  borderColor: string,
  shadowTex: THREE.CanvasTexture
): THREE.Group {
  const g = new THREE.Group();

  // Grounding ambient-occlusion drop shadow under the rug
  const ao = new THREE.Mesh(
    new THREE.PlaneGeometry(width + 0.55, height + 0.55),
    new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
    })
  );
  ao.rotation.x = -Math.PI / 2;
  ao.position.y = 0.008;
  g.add(ao);

  // Rounded rectangle extruded plush rug geometry
  const r = 0.34;
  const hw = width / 2;
  const hh = height / 2;
  const shape = new THREE.Shape();
  shape.moveTo(-hw + r, -hh);
  shape.lineTo(hw - r, -hh);
  shape.quadraticCurveTo(hw, -hh, hw, -hh + r);
  shape.lineTo(hw, hh - r);
  shape.quadraticCurveTo(hw, hh, hw - r, hh);
  shape.lineTo(-hw + r, hh);
  shape.quadraticCurveTo(-hw, hh, -hw, hh - r);
  shape.lineTo(-hw, -hh + r);
  shape.quadraticCurveTo(-hw, -hh, -hw + r, -hh);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.055,
    bevelEnabled: true,
    bevelSegments: 3,
    steps: 1,
    bevelSize: 0.025,
    bevelThickness: 0.02,
  });

  // Normalize top UVs cleanly into [0, 1] so chevron texture maps edge-to-edge!
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const px = pos.getX(i);
    const py = pos.getY(i);
    uv.setXY(i, (px + hw) / width, 1 - (py + hh) / height);
  }
  uv.needsUpdate = true;

  const topMat = new THREE.MeshStandardMaterial({
    map: rugTex,
    roughness: 0.93,
    metalness: 0.0,
    envMapIntensity: 0.14,
  });
  const sideMat = new THREE.MeshStandardMaterial({
    color: borderColor,
    roughness: 0.92,
    envMapIntensity: 0.16,
  });

  const rug = new THREE.Mesh(geo, [topMat, sideMat]);
  rug.rotation.x = Math.PI / 2;
  rug.position.y = 0.068;
  rug.receiveShadow = true;
  rug.castShadow = true;
  g.add(rug);

  // Tactile 3D cream yarn tassels along left & right edges!
  const tasselMat = new THREE.MeshStandardMaterial({ color: 0xfff5e4, roughness: 0.92 });
  const tasselCount = Math.max(8, Math.round(height * 2.4));
  const tasselGeo = new THREE.CapsuleGeometry(0.032, 0.22, 4, 8);
  for (const sx of [-1, 1]) {
    for (let i = 0; i < tasselCount; i++) {
      const f = tasselCount === 1 ? 0.5 : i / (tasselCount - 1);
      const tz = -hh + 0.38 + f * (height - 0.76);
      const t = new THREE.Mesh(tasselGeo, tasselMat);
      t.rotation.z = Math.PI / 2;
      t.rotation.y = (Math.sin(i * 1.9 + sx) * 0.16);
      t.position.set(sx * (hw + 0.14), 0.028, tz);
      t.castShadow = true;
      g.add(t);
    }
  }

  return g;
}

/**
 * Rich sunlit studio room edge props + animated tea steam + floating golden dust motes!
 */
export function buildRoomDecor(shadowTex: THREE.CanvasTexture): RoomDecorRig {
  const g = new THREE.Group();
  const steamPuffs: { mesh: THREE.Mesh; phase: number; baseX: number; baseZ: number }[] = [];

  const addAO = (x: number, z: number, r: number, opacity = 0.45) => {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(r * 2, r * 2),
      new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, opacity, depthWrite: false })
    );
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, 0.008, z);
    g.add(m);
  };

  // === 1. TOP-LEFT: Terracotta fringed runner + pastel sketchbook + wooden pencil ===
  const runnerGroup = new THREE.Group();
  runnerGroup.position.set(-5.1, 0.02, -3.55);
  runnerGroup.rotation.y = 0.14;
  const runner = new THREE.Mesh(
    new THREE.BoxGeometry(2.6, 0.03, 0.98),
    new THREE.MeshStandardMaterial({ color: 0xc8553d, roughness: 0.9 })
  );
  runner.receiveShadow = true;
  runnerGroup.add(runner);
  const creamMat = new THREE.MeshStandardMaterial({ color: 0xfdf3e3, roughness: 0.9 });
  for (let i = 0; i < 6; i++) {
    const f = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.02, 0.045), creamMat);
    f.position.set(-1.38, 0, -0.36 + i * 0.145);
    runnerGroup.add(f);
  }
  g.add(runnerGroup);

  // Cute pastel hardcover art sketchbook + wooden pencil
  addAO(-3.55, -3.75, 0.72, 0.35);
  const book = new THREE.Mesh(
    new THREE.BoxGeometry(0.95, 0.11, 0.72),
    new THREE.MeshStandardMaterial({ color: 0xf4a261, roughness: 0.65 })
  );
  book.position.set(-3.55, 0.06, -3.75);
  book.rotation.y = -0.22;
  book.castShadow = true;
  g.add(book);
  const pages = new THREE.Mesh(
    new THREE.BoxGeometry(0.88, 0.085, 0.66),
    new THREE.MeshStandardMaterial({ color: 0xfffaf0, roughness: 0.85 })
  );
  pages.position.set(-3.53, 0.06, -3.75);
  pages.rotation.y = -0.22;
  g.add(pages);
  const pencil = new THREE.Mesh(
    new THREE.CylinderGeometry(0.032, 0.032, 0.88, 8),
    new THREE.MeshStandardMaterial({ color: 0xffd166, roughness: 0.45 })
  );
  pencil.rotation.z = Math.PI / 2;
  pencil.rotation.y = 0.32;
  pencil.position.set(-3.45, 0.14, -3.65);
  pencil.castShadow = true;
  g.add(pencil);

  // === 2. TOP-RIGHT: Lush Multi-Layered Potted Monstera Plant ===
  addAO(5.2, -3.55, 0.85, 0.48);
  const pot = new THREE.Mesh(
    new THREE.CylinderGeometry(0.46, 0.35, 0.52, 20),
    new THREE.MeshStandardMaterial({ color: 0xd97d54, roughness: 0.68 })
  );
  pot.position.set(5.2, 0.26, -3.55);
  pot.castShadow = true;
  g.add(pot);
  const rim = new THREE.Mesh(
    new THREE.TorusGeometry(0.45, 0.055, 10, 22),
    new THREE.MeshStandardMaterial({ color: 0xc96b43, roughness: 0.65 })
  );
  rim.rotation.x = Math.PI / 2;
  rim.position.set(5.2, 0.51, -3.55);
  g.add(rim);
  const soil = new THREE.Mesh(
    new THREE.CylinderGeometry(0.41, 0.41, 0.05, 18),
    new THREE.MeshStandardMaterial({ color: 0x4d3426, roughness: 0.95 })
  );
  soil.position.set(5.2, 0.49, -3.55);
  g.add(soil);

  const leafMat1 = new THREE.MeshStandardMaterial({ color: 0x388e4e, roughness: 0.36 });
  const leafMat2 = new THREE.MeshStandardMaterial({ color: 0x52ad64, roughness: 0.32 });
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + 0.3;
    const tier = i % 2;
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.27, 14, 10), tier === 0 ? leafMat1 : leafMat2);
    leaf.scale.set(1.55, 0.18, 0.82);
    const rad = tier === 0 ? 0.42 : 0.26;
    leaf.position.set(5.2 + Math.cos(a) * rad, 0.58 + tier * 0.14, -3.55 + Math.sin(a) * rad);
    leaf.rotation.y = -a;
    leaf.rotation.z = tier === 0 ? -0.18 : 0.2;
    leaf.castShadow = true;
    g.add(leaf);
  }

  // === 3. BOTTOM-LEFT: Wooden Coaster + Steaming Matcha Latte Mug + Pink Macaron ===
  addAO(-5.15, 3.35, 0.7, 0.42);
  const coaster = new THREE.Mesh(
    new THREE.CylinderGeometry(0.5, 0.5, 0.045, 22),
    new THREE.MeshStandardMaterial({ color: 0xb07d4f, roughness: 0.68 })
  );
  coaster.position.set(-5.15, 0.022, 3.35);
  g.add(coaster);
  const cup = new THREE.Mesh(
    new THREE.CylinderGeometry(0.3, 0.26, 0.38, 22),
    new THREE.MeshStandardMaterial({ color: 0xfffaf0, roughness: 0.25, metalness: 0.04 })
  );
  cup.position.set(-5.15, 0.22, 3.35);
  cup.castShadow = true;
  g.add(cup);
  const handle = new THREE.Mesh(
    new THREE.TorusGeometry(0.12, 0.036, 8, 16, Math.PI),
    new THREE.MeshStandardMaterial({ color: 0xfffaf0, roughness: 0.25 })
  );
  handle.position.set(-4.84, 0.22, 3.35);
  handle.rotation.z = -Math.PI / 2;
  g.add(handle);
  const tea = new THREE.Mesh(
    new THREE.CylinderGeometry(0.255, 0.255, 0.04, 20),
    new THREE.MeshStandardMaterial({ color: 0x82b85c, roughness: 0.18 })
  );
  tea.position.set(-5.15, 0.4, 3.35);
  g.add(tea);
  // Latte art heart dot!
  const foam = new THREE.Mesh(
    new THREE.SphereGeometry(0.08, 12, 8),
    new THREE.MeshBasicMaterial({ color: 0xf7faec })
  );
  foam.scale.set(1.1, 0.2, 0.9);
  foam.position.set(-5.15, 0.425, 3.35);
  g.add(foam);

  // Cute pink macaron on a tiny porcelain saucer next to the mug
  addAO(-4.15, 3.65, 0.36, 0.35);
  const plate = new THREE.Mesh(
    new THREE.CylinderGeometry(0.32, 0.25, 0.04, 18),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.22 })
  );
  plate.position.set(-4.15, 0.02, 3.65);
  g.add(plate);
  const macMat = new THREE.MeshStandardMaterial({ color: 0xffa6c1, roughness: 0.45 });
  const macCream = new THREE.MeshStandardMaterial({ color: 0xfff6e5, roughness: 0.5 });
  const mBot = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.16, 0.065, 16), macMat);
  mBot.position.set(-4.15, 0.075, 3.65);
  g.add(mBot);
  const mMid = new THREE.Mesh(new THREE.CylinderGeometry(0.165, 0.165, 0.045, 16), macCream);
  mMid.position.set(-4.15, 0.125, 3.65);
  g.add(mMid);
  const mTop = new THREE.Mesh(new THREE.SphereGeometry(0.17, 16, 10), macMat);
  mTop.scale.set(1, 0.48, 1);
  mTop.position.set(-4.15, 0.155, 3.65);
  mTop.castShadow = true;
  g.add(mTop);

  // Animated steam wisps above matcha mug
  const steamMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.28, depthWrite: false });
  for (let i = 0; i < 4; i++) {
    const puff = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), steamMat.clone());
    g.add(puff);
    steamPuffs.push({ mesh: puff, phase: i * 0.25, baseX: -5.15, baseZ: 3.35 });
  }

  // === 4. BOTTOM-RIGHT: Wooden Yuzu Spa Bowl + Rolled Striped Towel ===
  addAO(5.2, 3.35, 0.72, 0.44);
  const bowl = new THREE.Mesh(
    new THREE.CylinderGeometry(0.52, 0.36, 0.24, 22),
    new THREE.MeshStandardMaterial({ color: 0x9e6338, roughness: 0.58 })
  );
  bowl.position.set(5.2, 0.12, 3.35);
  bowl.castShadow = true;
  g.add(bowl);
  const yuzuMat = new THREE.MeshStandardMaterial({ color: 0xffa61a, roughness: 0.22, metalness: 0.05 });
  const leafSmall = new THREE.MeshStandardMaterial({ color: 0x3ea34b, roughness: 0.45 });
  for (const [ox, oz] of [[-0.15, -0.07], [0.16, -0.04], [0, 0.15]]) {
    const y = new THREE.Mesh(new THREE.SphereGeometry(0.15, 16, 12), yuzuMat);
    y.scale.set(1.04, 0.86, 1.04);
    y.position.set(5.2 + ox, 0.28, 3.35 + oz);
    y.castShadow = true;
    g.add(y);
  }
  const yLeaf = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 8), leafSmall);
  yLeaf.scale.set(1.5, 0.25, 0.7);
  yLeaf.position.set(5.28, 0.4, 3.45);
  g.add(yLeaf);

  // Rolled striped spa towel beside the yuzu bowl
  addAO(4.1, 3.75, 0.55, 0.34);
  const towelRoll = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18, 0.18, 0.85, 18),
    new THREE.MeshStandardMaterial({ color: 0xfff8ec, roughness: 0.88 })
  );
  towelRoll.rotation.z = Math.PI / 2;
  towelRoll.rotation.y = 0.28;
  towelRoll.position.set(4.1, 0.18, 3.75);
  towelRoll.castShadow = true;
  g.add(towelRoll);
  const band = new THREE.Mesh(
    new THREE.CylinderGeometry(0.186, 0.186, 0.14, 18),
    new THREE.MeshStandardMaterial({ color: 0x76c7b7, roughness: 0.82 })
  );
  band.rotation.z = Math.PI / 2;
  band.rotation.y = 0.28;
  band.position.set(4.1, 0.18, 3.75);
  g.add(band);

  // === 5. Floating Golden Sunlit Dust Motes (magical cozy studio atmosphere!) ===
  const moteCount = 34;
  const motePositions = new Float32Array(moteCount * 3);
  const moteSeeds: { x: number; y: number; z: number; sp: number }[] = [];
  for (let i = 0; i < moteCount; i++) {
    const x = (Math.random() - 0.5) * 11.5;
    const y = 0.5 + Math.random() * 2.8;
    const z = (Math.random() - 0.5) * 7.8;
    motePositions[i * 3] = x;
    motePositions[i * 3 + 1] = y;
    motePositions[i * 3 + 2] = z;
    moteSeeds.push({ x, y, z, sp: 0.3 + Math.random() * 0.55 });
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePositions, 3));
  const moteMat = new THREE.PointsMaterial({
    color: 0xfff4c2,
    size: 0.11,
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const motes = new THREE.Points(moteGeo, moteMat);
  g.add(motes);

  const update = (time: number) => {
    // Animate warm tea steam wisps
    for (const s of steamPuffs) {
      const cycle = (time * 0.34 + s.phase) % 1;
      s.mesh.position.set(
        s.baseX + Math.sin(time * 1.8 + s.phase * 6) * 0.07,
        0.46 + cycle * 0.65,
        s.baseZ + Math.cos(time * 1.4 + s.phase * 6) * 0.05
      );
      const sc = 0.55 + cycle * 1.15;
      s.mesh.scale.setScalar(sc);
      (s.mesh.material as THREE.MeshBasicMaterial).opacity = Math.sin(cycle * Math.PI) * 0.26;
    }

    // Drift golden sunbeam motes gently
    const arr = moteGeo.attributes.position.array as Float32Array;
    for (let i = 0; i < moteCount; i++) {
      const m = moteSeeds[i];
      arr[i * 3] = m.x + Math.sin(time * m.sp + i) * 0.25;
      arr[i * 3 + 1] = m.y + Math.cos(time * m.sp * 0.8 + i * 2) * 0.18;
      arr[i * 3 + 2] = m.z + Math.sin(time * m.sp * 0.6 + i * 1.3) * 0.22;
    }
    moteGeo.attributes.position.needsUpdate = true;
  };

  return { group: g, update };
}

/**
 * Decorative 3D obstacle placed on blocked grid cells (Levels 4–6!) with animated ripples/steam.
 */
export function buildGridObstacle(
  style: 'cushion' | 'yuzu-tub' | 'lotus-pond',
  theme: AnimalTheme
): { group: THREE.Group; update: (t: number) => void } {
  const g = new THREE.Group();
  let ripple: THREE.Mesh | null = null;
  const floatingYuzus: { mesh: THREE.Mesh; baseY: number; ph: number }[] = [];

  if (style === 'cushion') {
    const color = theme === 'capybara' ? 0xf2b56b : theme === 'corgi' ? 0xf59ca9 : 0xa3d977;
    const cushion = new THREE.Mesh(
      new THREE.CylinderGeometry(0.42, 0.44, 0.24, 22),
      new THREE.MeshStandardMaterial({ color, roughness: 0.8 })
    );
    cushion.position.y = 0.14;
    cushion.castShadow = true;
    g.add(cushion);
    const btn = new THREE.Mesh(
      new THREE.SphereGeometry(0.075, 10, 8),
      new THREE.MeshStandardMaterial({ color: 0xfff6e5, roughness: 0.45 })
    );
    btn.scale.set(1, 0.45, 1);
    btn.position.y = 0.27;
    g.add(btn);
  } else if (style === 'yuzu-tub') {
    const wood = new THREE.Mesh(
      new THREE.CylinderGeometry(0.45, 0.4, 0.36, 22),
      new THREE.MeshStandardMaterial({ color: 0xb97a45, roughness: 0.6 })
    );
    wood.position.y = 0.2;
    wood.castShadow = true;
    g.add(wood);
    const hoop = new THREE.Mesh(
      new THREE.TorusGeometry(0.435, 0.026, 8, 24),
      new THREE.MeshStandardMaterial({ color: 0xe3b352, roughness: 0.3, metalness: 0.45 })
    );
    hoop.rotation.x = Math.PI / 2;
    hoop.position.y = 0.22;
    g.add(hoop);
    const water = new THREE.Mesh(
      new THREE.CylinderGeometry(0.39, 0.39, 0.04, 22),
      new THREE.MeshStandardMaterial({ color: 0x7ee2ea, roughness: 0.1, metalness: 0.08 })
    );
    water.position.y = 0.36;
    g.add(water);

    ripple = new THREE.Mesh(
      new THREE.RingGeometry(0.12, 0.16, 24),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.45, side: THREE.DoubleSide })
    );
    ripple.rotation.x = -Math.PI / 2;
    ripple.position.y = 0.386;
    g.add(ripple);

    const yMat = new THREE.MeshStandardMaterial({ color: 0xffa61a, roughness: 0.22 });
    const coords: [number, number][] = [[-0.14, -0.08], [0.16, 0.08], [0.02, -0.16]];
    coords.forEach(([ox, oz], idx) => {
      const y = new THREE.Mesh(new THREE.SphereGeometry(0.1, 14, 12), yMat);
      y.position.set(ox, 0.41, oz);
      g.add(y);
      floatingYuzus.push({ mesh: y, baseY: 0.41, ph: idx * 2.1 });
    });
  } else {
    const rim = new THREE.Mesh(
      new THREE.CylinderGeometry(0.45, 0.46, 0.18, 22),
      new THREE.MeshStandardMaterial({ color: 0x9aa5b1, roughness: 0.72 })
    );
    rim.position.y = 0.11;
    rim.castShadow = true;
    g.add(rim);
    const pond = new THREE.Mesh(
      new THREE.CylinderGeometry(0.38, 0.38, 0.04, 22),
      new THREE.MeshStandardMaterial({ color: 0x5cd4ca, roughness: 0.1, metalness: 0.06 })
    );
    pond.position.y = 0.2;
    g.add(pond);
    ripple = new THREE.Mesh(
      new THREE.RingGeometry(0.12, 0.16, 24),
      new THREE.MeshBasicMaterial({ color: 0xe6fffc, transparent: true, opacity: 0.45, side: THREE.DoubleSide })
    );
    ripple.rotation.x = -Math.PI / 2;
    ripple.position.y = 0.225;
    g.add(ripple);
    const pad = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.18, 0.02, 16),
      new THREE.MeshStandardMaterial({ color: 0x4ca95c, roughness: 0.4 })
    );
    pad.position.set(-0.08, 0.235, 0.05);
    g.add(pad);
    const flower = new THREE.Mesh(
      new THREE.SphereGeometry(0.11, 12, 10),
      new THREE.MeshStandardMaterial({ color: 0xff85a2, roughness: 0.3 })
    );
    flower.scale.set(1, 0.65, 1);
    flower.position.set(0.08, 0.265, -0.05);
    g.add(flower);
  }

  const update = (t: number) => {
    if (ripple) {
      const cyc = (t * 0.48) % 1;
      const sc = 0.4 + cyc * 1.9;
      ripple.scale.set(sc, sc, 1);
      (ripple.material as THREE.MeshBasicMaterial).opacity = (1 - cyc) * 0.48;
    }
    for (const fy of floatingYuzus) {
      fy.mesh.position.y = fy.baseY + Math.sin(t * 2.6 + fy.ph) * 0.015;
    }
  };

  return { group: g, update };
}
