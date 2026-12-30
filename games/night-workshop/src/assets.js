// 写实模型加载：每个模型只下载一次，make() 克隆时共享几何和材质。
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

export const ASSET_BASE = new URL('../assets/', import.meta.url).href;
const WORLD_SCALE = 20; // 1 单位 = 5 厘米

// 清单说明哪些文件真的存在，避免一串 404。没有清单就当什么都没有。
let manifestPromise = null;
export function loadManifest() {
  manifestPromise ??= fetch(`${ASSET_BASE}manifest.json`)
    .then((r) => (r.ok ? r.json() : {}))
    .catch(() => ({}))
    .then((m) => ({ models: m.models ?? [], tex: m.tex ?? [], hdri: !!m.hdri }));
  return manifestPromise;
}

// 标记为共享：stage.clear() 不会释放
export function markShared(root) {
  root.traverse((o) => {
    if (o.geometry) o.geometry.userData.shared = true;
    for (const m of [o.material].flat()) {
      if (!m) continue;
      m.userData.shared = true;
      for (const v of Object.values(m)) if (v?.isTexture) v.userData.shared = true;
    }
  });
  return root;
}

export function createAssets() {
  const loader = new GLTFLoader();
  const ready = new Map(); // 名称 -> 原型
  const jobs = new Map(); // 名称 -> 加载中的 Promise

  function prepare(scene) {
    scene.updateMatrixWorld(true);
    scene.traverse((o) => {
      if (!o.isMesh) return;
      o.castShadow = o.receiveShadow = true;
      for (const m of [o.material].flat()) {
        for (const v of Object.values(m)) if (v?.isTexture) v.anisotropy = 8;
        const glass = /glass/i.test(m.name);
        // 透射要整屏重画一遍，分屏太贵：玻璃换成普通半透明，误标了透射的金属保持不透明
        m.transmission = 0;
        if (m.transparent || glass) {
          if (glass) { m.transparent = true; m.map = null; m.color.set('#dfe9ee'); m.opacity = 0.16; m.metalness = 0; m.metalnessMap = m.roughnessMap = null; m.roughness = 0.08; }
          m.depthWrite = false;
          o.castShadow = false;
        }
      }
    });
    return markShared(scene);
  }

  function loadOne(name) {
    if (!jobs.has(name)) {
      jobs.set(name, loadManifest().then(async (m) => {
        if (!m.models.includes(name)) return;
        try {
          const gltf = await loader.loadAsync(`${ASSET_BASE}models/${name}/${name}_1k.gltf`);
          ready.set(name, prepare(gltf.scene));
        } catch { /* 缺文件就用占位 */ }
      }));
    }
    return jobs.get(name);
  }

  return {
    async load(names = [], onProgress) {
      const list = [...new Set(names)];
      let done = 0;
      onProgress?.(list.length ? 0 : 1);
      await Promise.all(list.map((n) => loadOne(n).then(() => onProgress?.(++done / list.length))));
    },
    has: (name) => ready.has(name),
    make(name) {
      const proto = ready.get(name);
      if (!proto) return null;
      const root = new THREE.Group(); // 外面套一层，调用方可以随便改 scale
      root.name = name;
      const inner = proto.clone(true);
      inner.scale.multiplyScalar(WORLD_SCALE);
      inner.position.multiplyScalar(WORLD_SCALE);
      root.add(inner);
      return root;
    },
  };
}
