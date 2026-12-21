import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

// Static display models only. Budget both the download and the expanded scene.
const MiB = 1024 * 1024;
const maxBytes = 40 * MiB;
const invalid = 'Choose a self-contained, uncompressed GLB 2.0 model.';
const complex = 'Use a simpler static model with up to 500,000 triangles.';
const textureError = 'Use embedded PNG or JPEG textures up to 4096 px per side and 32 megapixels in total.';
const extensions = new Set([
  'KHR_materials_unlit', 'KHR_materials_specular', 'KHR_materials_ior',
  'KHR_materials_emissive_strength', 'KHR_texture_transform',
]);

function requireValid(ok, message = invalid) {
  if (!ok) throw new Error(message);
}

function integer(n, min, max) {
  return Number.isSafeInteger(n) && n >= min && n <= max;
}

function lookup(list, index) {
  requireValid(Array.isArray(list) && integer(index, 0, list.length - 1));
  return list[index];
}

async function readLocal(input) {
  const url = new URL(input, location.href);
  requireValid(url.origin === location.origin && !url.username && !url.password &&
    ['blob:', 'http:', 'https:'].includes(url.protocol), 'Choose a local model.');
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 30000);
  try {
    const response = await fetch(url, {
      mode: 'same-origin', redirect: 'error', credentials: 'omit', referrerPolicy: 'no-referrer',
      cache: 'no-store', signal: controller.signal,
    });
    requireValid(response.ok && response.body, 'Could not read the model.');
    const tooLarge = 'Choose a GLB file no larger than 40 MiB.';
    requireValid(Number(response.headers.get('Content-Length')) <= maxBytes, tooLarge);
    const reader = response.body.getReader();
    const chunks = [];
    let size = 0;
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      requireValid(size <= maxBytes, tooLarge);
      chunks.push(value);
    }
    const bytes = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.length;
    }
    return bytes.buffer;
  } finally {
    clearTimeout(timeout);
    controller.abort();
  }
}

// Inspect image headers before GLTFLoader hands compressed bytes to the browser.
function imagePixels(data, type) {
  const valid = ok => requireValid(ok, textureError);
  const area = (w, h) => {
    valid(integer(w, 1, 4096) && integer(h, 1, 4096));
    return w * h;
  };
  valid(data.byteLength >= 24);
  if (type === 'image/png') {
    valid(data.getUint32(0) === 0x89504e47 && data.getUint32(4) === 0x0d0a1a0a &&
      data.getUint32(8) === 13 && data.getUint32(12) === 0x49484452);
    // Ignore image metadata. Animated PNGs are outside this static profile.
    for (let i = 33; i + 12 <= data.byteLength; i += data.getUint32(i) + 12) {
      const kind = data.getUint32(i + 4);
      valid(kind !== 0x6163544c);
      if (kind === 0x49444154) return area(data.getUint32(16), data.getUint32(20));
    }
  } else if (type === 'image/jpeg') {
    valid(data.getUint16(0) === 0xffd8);
    let i = 2;
    while (i + 9 <= data.byteLength) {
      valid(data.getUint8(i++) === 0xff);
      while (i < data.byteLength && data.getUint8(i) === 0xff) i++;
      valid(i + 8 <= data.byteLength);
      const marker = data.getUint8(i++);
      const length = data.getUint16(i);
      valid(length >= 2 && i + length <= data.byteLength && marker !== 0xda);
      if ([0xc0, 0xc1, 0xc2].includes(marker)) {
        valid(length >= 8);
        return area(data.getUint16(i + 5), data.getUint16(i + 3));
      }
      i += length;
    }
  }
  throw new Error(textureError);
}

function checkMetadata(value, depth = 0) {
  requireValid(depth <= 32, complex);
  if (typeof value === 'number') requireValid(Number.isFinite(value));
  if (value === null || typeof value !== 'object') return;
  for (const [key, child] of Object.entries(value)) {
    requireValid(!['uri', '__proto__', 'constructor', 'prototype'].includes(key));
    if (key === 'extensions') requireValid(child && Object.keys(child).every(k => extensions.has(k)));
    checkMetadata(child, depth + 1);
  }
}

function inspect(bytes) {
  const data = new DataView(bytes);
  const u32 = offset => data.getUint32(offset, true);
  requireValid(bytes.byteLength >= 32 && u32(0) === 0x46546c67 && u32(4) === 2 &&
    u32(8) === bytes.byteLength && u32(16) === 0x4e4f534a);
  const jsonSize = u32(12);
  const bin = 28 + jsonSize;
  requireValid(jsonSize <= MiB && jsonSize % 4 === 0 && bin <= bytes.byteLength &&
    u32(bin - 4) === 0x004e4942 && u32(bin - 8) === bytes.byteLength - bin);
  let doc;
  try {
    doc = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(new Uint8Array(bytes, 20, jsonSize)));
  } catch {
    throw new Error(invalid);
  }
  checkMetadata(doc);
  requireValid(doc?.asset?.version === '2.0' && doc.buffers?.length === 1 &&
    doc.scenes?.length === 1 && (doc.scene ?? 0) === 0);
  const length = lookup(doc.buffers, 0).byteLength;
  requireValid(integer(bytes.byteLength - bin - length, 0, 3));
  for (const name of ['extensionsUsed', 'extensionsRequired']) {
    requireValid(!doc[name] || (Array.isArray(doc[name]) && doc[name].every(k => extensions.has(k))));
  }
  for (const [name, max] of Object.entries({
    animations: 0, skins: 0, cameras: 0, nodes: 256, meshes: 96, materials: 48,
    textures: 16, images: 16, samplers: 16, accessors: 768, bufferViews: 768,
  })) {
    if (doc[name] !== undefined) requireValid(Array.isArray(doc[name]) && doc[name].length <= max, complex);
  }

  // Buffer views are copied by the loader. Bound overlapping slices too.
  let copied = 0;
  for (const view of doc.bufferViews ?? []) {
    const start = view.byteOffset ?? 0;
    requireValid(view.buffer === 0 && integer(start, 0, length) &&
      integer(view.byteLength, 1, length - start));
    copied += view.byteLength;
    requireValid(copied <= maxBytes * 2, complex);
  }
  let total = 0;
  const pixels = (doc.images ?? []).map(image => {
    const view = lookup(doc.bufferViews, image.bufferView);
    const raw = new DataView(bytes, bin + (view.byteOffset ?? 0), view.byteLength);
    const count = imagePixels(raw, image.mimeType);
    total += count;
    requireValid(total <= 32 * MiB, textureError);
    return count;
  });
  let textureArea = 0;
  for (const texture of doc.textures ?? []) {
    textureArea += lookup(pixels, texture.source);
    requireValid(textureArea <= 32 * MiB, textureError);
  }

  for (const a of doc.accessors ?? []) {
    const view = lookup(doc.bufferViews, a.bufferView);
    const width = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[a.type];
    const unit = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 }[a.componentType];
    const stride = view.byteStride ?? width * unit;
    const offset = a.byteOffset ?? 0;
    requireValid(!a.sparse && integer(a.count, 1, 1500000) && integer(offset, 0, view.byteLength) &&
      integer(stride, width * unit, 252) && stride % unit === 0 && offset % unit === 0 &&
      offset + (a.count - 1) * stride + width * unit <= view.byteLength, complex);
  }

  // Count each mesh instance. Limit depth and reject cyclic or shared node graphs.
  let vertices = 0, triangles = 0, draws = 0;
  const seen = new Set();
  function visit(index, depth) {
    requireValid(depth <= 32 && !seen.has(index), complex);
    seen.add(index);
    const node = lookup(doc.nodes, index);
    requireValid(node.skin === undefined && node.camera === undefined);
    if (node.mesh !== undefined) {
      const mesh = lookup(doc.meshes, node.mesh);
      requireValid(Array.isArray(mesh.primitives));
      for (const p of mesh.primitives) {
        requireValid(++draws <= 96 && (p.mode ?? 4) === 4 && !p.targets, complex);
        const position = lookup(doc.accessors, p.attributes?.POSITION);
        requireValid(position.type === 'VEC3' && position.componentType === 5126);
        for (const [name, i] of Object.entries(p.attributes)) {
          requireValid(/^(POSITION|NORMAL|TANGENT|TEXCOORD_[0-3]|COLOR_0)$/.test(name) &&
            lookup(doc.accessors, i).count === position.count);
        }
        let count = position.count;
        if (p.indices !== undefined) {
          const indices = lookup(doc.accessors, p.indices);
          requireValid(indices.type === 'SCALAR' && [5121, 5123, 5125].includes(indices.componentType));
          count = indices.count;
        }
        vertices += position.count;
        triangles += count / 3;
        requireValid(count % 3 === 0 && vertices <= 800000 && triangles <= 500000, complex);
      }
    }
    requireValid(node.children === undefined || Array.isArray(node.children));
    for (const child of node.children ?? []) visit(child, depth + 1);
  }
  const roots = lookup(doc.scenes, 0).nodes;
  requireValid(Array.isArray(roots));
  for (const index of roots) visit(index, 0);
  requireValid(draws > 0);
}

function fit(model) {
  const root = new THREE.Group();
  const frame = new THREE.Group();
  root.add(frame);
  frame.add(model);
  const resources = new Set(), bitmaps = new Set();
  function dispose() {
    root.removeFromParent();
    for (const item of resources) item.dispose();
    for (const image of bitmaps) image.close();
    resources.clear();
    bitmaps.clear();
    root.clear();
  }
  model.traverse(mesh => {
    if (!mesh.isMesh) return;
    resources.add(mesh.geometry);
    resources.add(mesh.material);
    for (const value of Object.values(mesh.material)) {
      if (!value?.isTexture) continue;
      resources.add(value);
      if (value.image?.close) bitmaps.add(value.image);
    }
  });
  try {
    model.traverse(mesh => {
      if (!mesh.isMesh) return;
      const geometry = mesh.geometry;
      const index = geometry.index;
      if (index) {
        for (let i = 0; i < index.count; i++) {
          requireValid(index.getX(i) < geometry.attributes.position.count);
        }
      }
      if (!geometry.attributes.normal) geometry.computeVertexNormals();
      geometry.computeBoundingBox();
      geometry.computeBoundingSphere();
      if (mesh.material.isMeshBasicMaterial) {
        const { color, map, side, vertexColors, opacity, transparent, alphaTest } = mesh.material;
        mesh.material = new THREE.MeshStandardMaterial({
          color, map, side, vertexColors, opacity, transparent, alphaTest, roughness: 0.8,
        });
        resources.add(mesh.material);
      }
      mesh.castShadow = mesh.receiveShadow = true;
    });
    const bounds = new THREE.Box3().setFromObject(model, true);
    const size = bounds.getSize(new THREE.Vector3());
    const span = Math.max(size.x, size.y, size.z);
    const center = bounds.getCenter(new THREE.Vector3());
    requireValid(span > 1e-7 && span < 1e7 && center.length() < 1e7, complex);
    const scale = 2.65 / span;
    frame.scale.setScalar(scale);
    frame.position.set(-center.x, -bounds.min.y, -center.z).multiplyScalar(scale);
    root.updateMatrixWorld(true);
    return { root, dispose };
  } catch (error) {
    dispose();
    throw error;
  }
}

export async function loadExhibit(url) {
  if(url instanceof Blob) requireValid(url.size<=maxBytes, 'Choose a GLB file no larger than 40 MiB.');
  const bytes = url instanceof Blob ? await url.arrayBuffer() : await readLocal(url);
  inspect(bytes);
  const manager = new THREE.LoadingManager();
  const generated = new Set();
  let failed = false;
  manager.onError = () => { failed = true; };
  manager.setURLModifier(resource => {
    // Only the loader's own temporary URLs for the validated embedded images.
    requireValid(resource.startsWith('blob:'));
    generated.add(resource);
    return resource;
  });
  try {
    const gltf = await new GLTFLoader(manager).parseAsync(bytes, '');
    const result = fit(gltf.scene);
    if (failed) {
      result.dispose();
      throw new Error(textureError);
    }
    return result;
  } finally {
    for (const resource of generated) URL.revokeObjectURL(resource);
  }
}

// Gentle reflections for the park's sun and hemisphere lighting. Leave the sky intact.
export function studioLight(renderer, scene) {
  const previous = scene.environment;
  const intensity = scene.environmentIntensity;
  const room = new RoomEnvironment();
  const generator = new THREE.PMREMGenerator(renderer);
  let target;
  try {
    target = generator.fromScene(room, 0.08, 0.1, 100, { size: 128 });
  } finally {
    generator.dispose();
    room.dispose();
  }
  scene.environment = target.texture;
  scene.environmentIntensity = 0.36;
  return () => {
    if (!target) return;
    if (scene.environment === target.texture) {
      scene.environment = previous;
      scene.environmentIntensity = intensity;
    }
    target.dispose();
    target = null;
  };
}
