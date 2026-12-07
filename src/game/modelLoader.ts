import * as THREE from 'three';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js';

const gltfLoader = new GLTFLoader();
const fbxLoader = new FBXLoader();
const objLoader = new OBJLoader();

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
        // Keep imported Meshy PBR materials vibrant and never overly metallic/dark
        if (typeof std.metalness === 'number' && std.metalness > 0.65 && !std.metalnessMap) {
          std.metalness = 0.2;
        }
        if (typeof std.roughness === 'number' && std.roughness < 0.25) {
          std.roughness = 0.35;
        }
        if ('envMapIntensity' in std) {
          std.envMapIntensity = 1.15;
        }
        std.needsUpdate = true;
      });
    }
  });
  return root;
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
 * Also builds crisp procedural 3D demo models (Rubber Duck / Crown Cat-Slime / Golden Trophy)
 * so users can 1-click test custom-3D-swap immediately even before uploading their own Meshy GLB!
 */
export function buildSampleCustom3D(kind: 'duck' | 'alien' | 'shiba'): THREE.Object3D {
  const g = new THREE.Group();
  if (kind === 'duck') {
    const yMat = new THREE.MeshStandardMaterial({ color: 0xffd22b, roughness: 0.26, metalness: 0.04 });
    const oMat = new THREE.MeshStandardMaterial({ color: 0xff7720, roughness: 0.35 });
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.42, 20, 16), yMat);
    body.scale.set(1.05, 0.82, 1.25);
    body.position.set(0, 0.34, 0.04);
    g.add(body);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.3, 20, 16), yMat);
    head.position.set(0, 0.72, -0.18);
    g.add(head);
    const beak = new THREE.Mesh(new THREE.SphereGeometry(0.14, 14, 12), oMat);
    beak.scale.set(1.2, 0.55, 1.35);
    beak.position.set(0, 0.68, -0.46);
    g.add(beak);
    const wingL = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 10), yMat);
    wingL.scale.set(0.5, 0.8, 1.35);
    wingL.position.set(-0.38, 0.38, 0.04);
    g.add(wingL);
    const wingR = wingL.clone();
    wingR.position.x = 0.38;
    g.add(wingR);
    const eyeMat = new THREE.MeshStandardMaterial({ color: 0x16161d, roughness: 0.1 });
    const glMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    for (const sx of [-1, 1]) {
      const e = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 10), eyeMat);
      e.position.set(sx * 0.14, 0.78, -0.4);
      g.add(e);
      const gl = new THREE.Mesh(new THREE.SphereGeometry(0.02, 8, 8), glMat);
      gl.position.set(sx * 0.14 - 0.015, 0.805, -0.445);
      g.add(gl);
    }
  } else if (kind === 'alien') {
    const gMat = new THREE.MeshStandardMaterial({ color: 0x72ef6e, roughness: 0.22, metalness: 0.06 });
    const suit = new THREE.MeshStandardMaterial({ color: 0x4361ee, roughness: 0.45 });
    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.28, 0.22, 10, 16), suit);
    torso.position.y = 0.32;
    g.add(torso);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.36, 20, 16), gMat);
    head.scale.set(1.12, 0.88, 1.0);
    head.position.y = 0.78;
    g.add(head);
    const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 0.24, 8), gMat);
    ant.position.y = 1.15;
    g.add(ant);
    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.08, 12, 10), new THREE.MeshStandardMaterial({ color: 0xffd166, emissive: 0xff9f1c, emissiveIntensity: 0.35 }));
    orb.position.y = 1.29;
    g.add(orb);
    const whiteMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const darkMat = new THREE.MeshBasicMaterial({ color: 0x111827 });
    for (const ex of [-0.15, 0, 0.15]) {
      const ew = new THREE.Mesh(new THREE.SphereGeometry(0.085, 12, 10), whiteMat);
      ew.position.set(ex, 0.82 + (ex === 0 ? 0.06 : 0), -0.3);
      g.add(ew);
      const ep = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 8), darkMat);
      ep.position.set(ex, 0.82 + (ex === 0 ? 0.06 : 0), -0.37);
      g.add(ep);
    }
  } else {
    // Round Chubby Shiba / Mochi Bear
    const fur = new THREE.MeshStandardMaterial({ color: 0xebb16c, roughness: 0.58 });
    const cream = new THREE.MeshStandardMaterial({ color: 0xfff7ea, roughness: 0.68 });
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.44, 22, 18), fur);
    body.scale.set(1.05, 0.92, 1.05);
    body.position.y = 0.42;
    g.add(body);
    const belly = new THREE.Mesh(new THREE.SphereGeometry(0.32, 16, 14), cream);
    belly.position.set(0, 0.36, -0.22);
    g.add(belly);
    for (const sx of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.24, 10), fur);
      ear.position.set(sx * 0.24, 0.82, -0.04);
      ear.rotation.z = sx * -0.25;
      g.add(ear);
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 10), new THREE.MeshBasicMaterial({ color: 0x1e1b18 }));
      eye.position.set(sx * 0.15, 0.52, -0.39);
      g.add(eye);
      const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), new THREE.MeshBasicMaterial({ color: 0xff8fab }));
      cheek.position.set(sx * 0.24, 0.43, -0.34);
      g.add(cheek);
    }
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 8), new THREE.MeshBasicMaterial({ color: 0x1e1b18 }));
    nose.position.set(0, 0.45, -0.45);
    g.add(nose);
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.055, 10, 20), new THREE.MeshStandardMaterial({ color: 0xe63946, roughness: 0.45 }));
    collar.rotation.x = Math.PI / 2;
    collar.position.y = 0.24;
    g.add(collar);
  }
  return polishImportedModel(g);
}
