import {
  inspectStaticAsset, MAX_GLTF_BYTES, readStaticGltf, triangleBounds,
  type StaticAsset, type StaticBufferSources,
} from "./staticGltf.js";

const GLB_MAGIC = 0x46546c67;
const JSON_CHUNK = 0x4e4f534a;
const BIN_CHUNK = 0x004e4942;
const ENCODER = new TextEncoder();
const DECODER = new TextDecoder("utf-8", { fatal: true });

export type GltfFormat = "gltf" | "glb";

export interface ModelFileInput {
  data: string | Uint8Array;
  files?: StaticBufferSources["files"];
}

export interface ModelFileOutput {
  data: Uint8Array;
  mimeType: "model/gltf+json" | "model/gltf-binary";
}

export function isGltfFormat(ext: string): ext is GltfFormat {
  return ext === "gltf" || ext === "glb";
}

function align4(size: number) {
  return Math.ceil(size / 4) * 4;
}

function readGlb(data: Uint8Array): { text: string; binary?: Uint8Array } {
  if (data.byteLength < 20) throw new Error("Binary glTF header is incomplete.");
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  if (view.getUint32(0, true) !== GLB_MAGIC || view.getUint32(4, true) !== 2) {
    throw new Error("Expected a GLB version 2 file.");
  }
  if (view.getUint32(8, true) !== data.length) throw new Error("GLB length does not match its header.");

  let text: string | undefined;
  let binary: Uint8Array | undefined;
  let chunkIndex = 0;
  let offset = 12;
  while (offset < data.length) {
    if (offset + 8 > data.length) throw new Error("GLB chunk header is incomplete.");
    const length = view.getUint32(offset, true);
    const type = view.getUint32(offset + 4, true);
    const end = offset + 8 + length;
    if (length % 4 !== 0 || end > data.length) throw new Error("GLB chunk is truncated or misaligned.");
    if (chunkIndex === 0 && type !== JSON_CHUNK) throw new Error("GLB must start with a JSON chunk.");
    if (type === JSON_CHUNK) {
      if (chunkIndex !== 0) throw new Error("GLB contains a misplaced JSON chunk.");
      text = DECODER.decode(data.subarray(offset + 8, end));
    } else if (type === BIN_CHUNK) {
      if (chunkIndex !== 1) throw new Error("GLB contains a misplaced BIN chunk.");
      binary = data.subarray(offset + 8, end);
    }
    chunkIndex++;
    offset = end;
  }
  if (text === undefined) throw new Error("GLB JSON chunk is missing.");
  return { text, binary };
}

export function readModelFile(format: GltfFormat, input: ModelFileInput): { asset: StaticAsset; text: string } {
  if ((typeof input.data === "string" ? input.data.length : input.data.byteLength) > MAX_GLTF_BYTES) {
    throw new Error("Model file exceeds the 32 MiB import limit.");
  }
  let text: string;
  let binary: Uint8Array | undefined;
  if (format === "glb") {
    if (typeof input.data === "string") throw new Error("Select a binary GLB file.");
    ({ text, binary } = readGlb(input.data));
  } else {
    text = typeof input.data === "string" ? input.data : DECODER.decode(input.data);
  }
  return { text, asset: readStaticGltf(text, { binary, files: input.files }) };
}

function base64(data: Uint8Array): string {
  const chunks: string[] = [];
  // Chunk length divisible by three keeps base64 padding at the end.
  const chunkLength = 24 * 1024;
  for (let start = 0; start < data.length; start += chunkLength) {
    chunks.push(btoa(String.fromCharCode(...data.subarray(start, start + chunkLength))));
  }
  return chunks.join("");
}

function encodeGlb(text: string, binary: Uint8Array): Uint8Array {
  const json = ENCODER.encode(text);
  const jsonLength = align4(json.length);
  const binaryLength = align4(binary.length);
  const binaryHeader = 20 + jsonLength;
  const size = binaryHeader + 8 + binaryLength;
  if (size > MAX_GLTF_BYTES) throw new Error("GLB output exceeds the 32 MiB model limit.");
  const data = new Uint8Array(size);
  const view = new DataView(data.buffer);
  view.setUint32(0, GLB_MAGIC, true);
  view.setUint32(4, 2, true);
  view.setUint32(8, size, true);
  view.setUint32(12, jsonLength, true);
  view.setUint32(16, JSON_CHUNK, true);
  data.fill(0x20, 20, binaryHeader);
  data.set(json, 20);
  view.setUint32(binaryHeader, binaryLength, true);
  view.setUint32(binaryHeader + 4, BIN_CHUNK, true);
  data.set(binary, binaryHeader + 8);
  return data;
}

interface BufferView {
  buffer: 0;
  byteOffset: number;
  byteLength: number;
  target: 34962 | 34963;
}

interface Accessor {
  bufferView: number;
  componentType: 5123 | 5125 | 5126;
  count: number;
  type: "SCALAR" | "VEC3";
  min?: number[];
  max?: number[];
}

/**
 * Encode a StaticAsset as `.gltf` (JSON + embedded buffer) or `.glb`.
 * CadShell Design → Export uses this for scene solids via `sceneToStaticAsset`.
 */
export function writeModelFile(format: GltfFormat, model: StaticAsset): ModelFileOutput {
  if (inspectStaticAsset(model).triangles === 0) throw new Error("The drawing has no triangle geometry to export.");
  const blocks: Array<{ offset: number; data: Uint8Array }> = [];
  const bufferViews: BufferView[] = [];
  const accessors: Accessor[] = [];
  let length = 0;

  function append(data: Uint8Array, target: BufferView["target"], accessor: Omit<Accessor, "bufferView">) {
    const offset = align4(length);
    length = offset + data.byteLength;
    if (length > MAX_GLTF_BYTES) throw new Error("Export geometry exceeds the 32 MiB model limit.");
    blocks.push({ offset, data });
    return accessors.push({
      ...accessor,
      bufferView: bufferViews.push({ buffer: 0, byteOffset: offset, byteLength: data.byteLength, target }) - 1,
    }) - 1;
  }

  function vectorAccessor(values: number[], positions: boolean): number {
    const data = new Uint8Array(values.length * 4);
    const view = new DataView(data.buffer);
    const encoded = values.map((number, i) => {
      const value = Math.fround(number);
      if (!Number.isFinite(value)) throw new Error("Vertex exceeds the float32 coordinate range.");
      view.setFloat32(i * 4, value, true);
      return value;
    });
    const bounds = positions ? triangleBounds(encoded) : undefined;
    return append(data, 34962, { componentType: 5126, count: values.length / 3, type: "VEC3", ...bounds });
  }

  function indexAccessor(indices: number[]): number {
    const sixteen = indices.every((index) => index < 65535);
    const data = new Uint8Array(indices.length * (sixteen ? 2 : 4));
    const view = new DataView(data.buffer);
    indices.forEach((index, i) => {
      if (sixteen) view.setUint16(i * 2, index, true);
      else view.setUint32(i * 4, index, true);
    });
    return append(data, 34963, { componentType: sixteen ? 5123 : 5125, count: indices.length, type: "SCALAR" });
  }

  const meshes = model.meshes.map((mesh) => ({
    name: mesh.name,
    primitives: mesh.primitives.map((primitive) => ({
      attributes: {
        POSITION: vectorAccessor(primitive.positions, true),
        NORMAL: primitive.normals ? vectorAccessor(primitive.normals, false) : undefined,
      },
      indices: indexAccessor(primitive.indices),
      material: primitive.material,
    })),
  }));
  const binary = new Uint8Array(length);
  for (const block of blocks) binary.set(block.data, block.offset);
  const json = JSON.stringify({
    asset: { version: "2.0", generator: "StudioCAD" },
    scene: 0,
    scenes: [{ nodes: model.roots }],
    nodes: model.nodes.map((node) => ({
      name: node.name, mesh: node.mesh, matrix: node.matrix,
      children: node.children.length > 0 ? node.children : undefined,
    })),
    meshes,
    materials: model.materials.length ? model.materials.map((material) => ({
      name: material.name,
      doubleSided: material.doubleSided,
      pbrMetallicRoughness: {
        baseColorFactor: material.baseColor,
        metallicFactor: material.metallic,
        roughnessFactor: material.roughness,
      },
    })) : undefined,
    buffers: [{
      byteLength: binary.byteLength,
      uri: format === "gltf" ? `data:application/octet-stream;base64,${base64(binary)}` : undefined,
    }],
    bufferViews,
    accessors,
  });

  if (format === "glb") return { data: encodeGlb(json, binary), mimeType: "model/gltf-binary" };
  const text = ENCODER.encode(json);
  if (text.byteLength > MAX_GLTF_BYTES) throw new Error("glTF output exceeds the 32 MiB model limit. Try GLB.");
  return { data: text, mimeType: "model/gltf+json" };
}
