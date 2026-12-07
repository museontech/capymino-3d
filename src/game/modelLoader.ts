import * as THREE from 'three';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js';

const gltfLoader = new GLTFLoader();
const fbxLoader = new FBXLoader();
const objLoader = new OBJLoader();

export async function loadCustom3DFile(file: File): Promise<THREE.Object3D> {
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  const url = URL.createObjectURL(file);
  try {
    if (ext === 'glb' || ext === 'gltf') {
      const gltf = await gltfLoader.loadAsync(url);
      return gltf.scene;
    }
    if (ext === 'fbx') {
      return await fbxLoader.loadAsync(url);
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
      return obj;
    }
    throw new Error('Supported formats: .glb, .gltf, .fbx, .obj');
  } finally {
    URL.revokeObjectURL(url);
  }
}
