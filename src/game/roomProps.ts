import * as THREE from 'three';
import { AnimalTheme } from './types';

/**
 * Cozy room props around the hardwood floor edges (echoing Catomino's warm sunlit studio!).
 */
export function buildRoomDecor(): THREE.Group {
  const g = new THREE.Group();

  // Top-left terracotta runner rug fringe + small ceramic plant
  const runner = new THREE.Mesh(
    new THREE.BoxGeometry(2.6, 0.025, 0.9),
    new THREE.MeshStandardMaterial({ color: 0xc8553d, roughness: 0.9 })
  );
  runner.position.set(-4.3, 0.015, -3.5);
  runner.rotation.y = 0.14;
  runner.receiveShadow = true;
  g.add(runner);

  // Potted leafy plant top-right edge
  const pot = new THREE.Mesh(
    new THREE.CylinderGeometry(0.42, 0.32, 0.48, 16),
    new THREE.MeshStandardMaterial({ color: 0xd97d54, roughness: 0.72 })
  );
  pot.position.set(4.6, 0.24, -3.45);
  pot.castShadow = true;
  g.add(pot);
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x3b8c52, roughness: 0.55 });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 10), leafMat);
    leaf.scale.set(1.5, 0.22, 0.75);
    leaf.position.set(4.6 + Math.cos(a) * 0.34, 0.52 + (i % 2) * 0.08, -3.45 + Math.sin(a) * 0.34);
    leaf.rotation.y = -a;
    leaf.castShadow = true;
    g.add(leaf);
  }

  // Cozy wooden coaster & matcha teacup bottom-left corner
  const coaster = new THREE.Mesh(
    new THREE.CylinderGeometry(0.46, 0.46, 0.04, 20),
    new THREE.MeshStandardMaterial({ color: 0xb07d4f, roughness: 0.7 })
  );
  coaster.position.set(-4.7, 0.02, 3.2);
  g.add(coaster);
  const cup = new THREE.Mesh(
    new THREE.CylinderGeometry(0.28, 0.24, 0.34, 18),
    new THREE.MeshStandardMaterial({ color: 0xf7f3e8, roughness: 0.35 })
  );
  cup.position.set(-4.7, 0.2, 3.2);
  cup.castShadow = true;
  g.add(cup);
  const tea = new THREE.Mesh(
    new THREE.CylinderGeometry(0.24, 0.24, 0.04, 18),
    new THREE.MeshStandardMaterial({ color: 0x89b963, roughness: 0.2 })
  );
  tea.position.set(-4.7, 0.36, 3.2);
  g.add(tea);

  // Cute wooden yuzu bowl bottom-right corner
  const bowl = new THREE.Mesh(
    new THREE.CylinderGeometry(0.48, 0.34, 0.22, 18),
    new THREE.MeshStandardMaterial({ color: 0x9e6338, roughness: 0.65 })
  );
  bowl.position.set(4.8, 0.11, 3.3);
  bowl.castShadow = true;
  g.add(bowl);
  const yuzuMat = new THREE.MeshStandardMaterial({ color: 0xffa61a, roughness: 0.25 });
  for (const [ox, oz] of [[-0.14, -0.06], [0.15, -0.04], [0, 0.14]]) {
    const y = new THREE.Mesh(new THREE.SphereGeometry(0.14, 14, 12), yuzuMat);
    y.scale.set(1, 0.85, 1);
    y.position.set(4.8 + ox, 0.26, 3.3 + oz);
    y.castShadow = true;
    g.add(y);
  }

  return g;
}

/**
 * Decorative 3D obstacle placed on blocked grid cells (Levels 4–6!).
 */
export function buildGridObstacle(
  style: 'cushion' | 'yuzu-tub' | 'lotus-pond',
  theme: AnimalTheme
): THREE.Group {
  const g = new THREE.Group();
  if (style === 'cushion') {
    const color = theme === 'capybara' ? 0xf2b56b : theme === 'corgi' ? 0xf59ca9 : 0xa3d977;
    const cushion = new THREE.Mesh(
      new THREE.CylinderGeometry(0.42, 0.44, 0.24, 20),
      new THREE.MeshStandardMaterial({ color, roughness: 0.82 })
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
      new THREE.CylinderGeometry(0.45, 0.4, 0.36, 20),
      new THREE.MeshStandardMaterial({ color: 0xb97a45, roughness: 0.65 })
    );
    wood.position.y = 0.2;
    wood.castShadow = true;
    g.add(wood);
    const hoop = new THREE.Mesh(
      new THREE.TorusGeometry(0.435, 0.025, 8, 24),
      new THREE.MeshStandardMaterial({ color: 0xd4a34b, roughness: 0.35, metalness: 0.4 })
    );
    hoop.rotation.x = Math.PI / 2;
    hoop.position.y = 0.22;
    g.add(hoop);
    const water = new THREE.Mesh(
      new THREE.CylinderGeometry(0.39, 0.39, 0.04, 20),
      new THREE.MeshStandardMaterial({ color: 0x8be2e8, roughness: 0.14, metalness: 0.05 })
    );
    water.position.y = 0.36;
    g.add(water);
    // Floating yuzu oranges!
    const yMat = new THREE.MeshStandardMaterial({ color: 0xffa61a, roughness: 0.25 });
    for (const [ox, oz] of [[-0.14, -0.08], [0.16, 0.08], [0.02, -0.16]]) {
      const y = new THREE.Mesh(new THREE.SphereGeometry(0.1, 12, 10), yMat);
      y.position.set(ox, 0.41, oz);
      g.add(y);
    }
  } else {
    // Glowing mini lotus pond
    const rim = new THREE.Mesh(
      new THREE.CylinderGeometry(0.45, 0.46, 0.18, 22),
      new THREE.MeshStandardMaterial({ color: 0x9aa5b1, roughness: 0.78 })
    );
    rim.position.y = 0.11;
    rim.castShadow = true;
    g.add(rim);
    const pond = new THREE.Mesh(
      new THREE.CylinderGeometry(0.38, 0.38, 0.04, 22),
      new THREE.MeshStandardMaterial({ color: 0x62d2c8, roughness: 0.12 })
    );
    pond.position.y = 0.2;
    g.add(pond);
    const pad = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.18, 0.02, 16),
      new THREE.MeshStandardMaterial({ color: 0x4ca95c, roughness: 0.45 })
    );
    pad.position.set(-0.08, 0.23, 0.05);
    g.add(pad);
    const flower = new THREE.Mesh(
      new THREE.SphereGeometry(0.11, 12, 10),
      new THREE.MeshStandardMaterial({ color: 0xff85a2, roughness: 0.35 })
    );
    flower.scale.set(1, 0.65, 1);
    flower.position.set(0.08, 0.26, -0.05);
    g.add(flower);
  }
  return g;
}
