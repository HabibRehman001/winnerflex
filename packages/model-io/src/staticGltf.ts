/**
 * StudioCAD static triangle subset of Khronos glTF 2.0.
 * Coordinates are metres. Arrays are JSON-safe for project snapshots.
 */
export type GltfVec3 = [number, number, number];
export type GltfColor = [number, number, number, number];

export interface GltfBounds {
  min: GltfVec3;
  max: GltfVec3;
}

export interface StaticMaterial {
  name: string;
  baseColor: GltfColor;
  metallic: number;
  roughness: number;
  doubleSided: boolean;
}

export interface StaticPrimitive {
  positions: number[];
  indices: number[];
  normals?: number[];
  material?: number;
}

export interface StaticMesh {
  name: string;
  primitives: StaticPrimitive[];
}

export interface StaticNode {
  name: string;
  children: number[];
  mesh?: number;
  /** Column-major local transform. */
  matrix?: number[];
}

export interface StaticAsset {
  roots: number[];
  nodes: StaticNode[];
  meshes: StaticMesh[];
  materials: StaticMaterial[];
}

type Fields = Record<string, unknown>;
const IDENTITY = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
export const MAX_GLTF_BYTES = 32 * 1024 * 1024;
const MAX_GEOMETRY_VALUES = 6_000_000;
const MAX_NODES = 10_000;

function fields(value: unknown, label: string): Fields {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error(`${label} must be an object.`);
  }
  return value as Fields;
}

function rows(value: unknown, label: string): unknown[] {
  if (value === undefined) return [];
  if (!Array.isArray(value)) throw new Error(`${label} must be an array.`);
  return value;
}

function integer(value: unknown, label: string): number {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 0) {
    throw new Error(`${label} must be a nonnegative integer.`);
  }
  return value;
}

function finite(value: unknown, label: string): number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw new Error(`${label} must be finite.`);
  }
  return value;
}

function tuple(value: unknown, length: number, label: string): number[] {
  if (!Array.isArray(value) || value.length !== length) {
    throw new Error(`${label} must have ${length} values.`);
  }
  return Array.from(value, (item) => finite(item, label));
}

function name(value: unknown, fallback: string): string {
  return typeof value === "string" && value.trim() ? value : fallback;
}

function factor(value: unknown, fallback: number): number {
  const result = value === undefined ? fallback : finite(value, "Material factor");
  if (result < 0 || result > 1) throw new Error("Material factors must be between 0 and 1.");
  return result;
}

function atIndex<T>(list: readonly T[], value: unknown, label: string): T {
  const index = integer(value, label);
  if (index >= list.length) throw new Error(`${label} ${index} is out of range.`);
  return list[index]!;
}

function nodeMatrix(node: Fields): number[] | undefined {
  const hasTrs = ["translation", "rotation", "scale"].some((key) => node[key] !== undefined);
  if (node.matrix !== undefined) {
    if (hasTrs) throw new Error("A node cannot specify both a matrix and TRS.");
    const matrix = tuple(node.matrix, 16, "Node matrix");
    if (matrix[3] !== 0 || matrix[7] !== 0 || matrix[11] !== 0 || matrix[15] !== 1) {
      throw new Error("Node matrix must be affine.");
    }
    return matrix;
  }
  if (!hasTrs) return undefined;

  const [tx, ty, tz] = (node.translation === undefined ? [0, 0, 0] : tuple(node.translation, 3, "Translation")) as GltfVec3;
  const [sx, sy, sz] = (node.scale === undefined ? [1, 1, 1] : tuple(node.scale, 3, "Scale")) as GltfVec3;
  const rotation = node.rotation === undefined ? [0, 0, 0, 1] : tuple(node.rotation, 4, "Rotation");
  const magnitude = Math.hypot(...rotation);
  if (Math.abs(magnitude - 1) > 0.001) throw new Error("Rotation must be a unit quaternion.");
  const [x, y, z, w] = rotation.map((value) => value / magnitude) as GltfColor;

  return [
    (1 - 2 * (y*y + z*z)) * sx, 2 * (x*y + z*w) * sx, 2 * (x*z - y*w) * sx, 0,
    2 * (x*y - z*w) * sy, (1 - 2 * (x*x + z*z)) * sy, 2 * (y*z + x*w) * sy, 0,
    2 * (x*z + y*w) * sz, 2 * (y*z - x*w) * sz, (1 - 2 * (x*x + y*y)) * sz, 0,
    tx, ty, tz, 1,
  ];
}

function multiply(left: number[], right: number[]): number[] {
  return right.map((_, i) => {
    const row = i % 4;
    const col = i - row;
    return left[row]! * right[col]! + left[row + 4]! * right[col + 1]!
      + left[row + 8]! * right[col + 2]! + left[row + 12]! * right[col + 3]!;
  });
}

export function triangleBounds(positions: number[], matrix = IDENTITY): GltfBounds {
  const min: GltfVec3 = [Infinity, Infinity, Infinity];
  const max: GltfVec3 = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < positions.length; i += 3) {
    const x = positions[i]!;
    const y = positions[i + 1]!;
    const z = positions[i + 2]!;
    for (let axis = 0; axis < 3; axis++) {
      const value = matrix[axis]! * x + matrix[axis + 4]! * y + matrix[axis + 8]! * z + matrix[axis + 12]!;
      if (!Number.isFinite(value)) throw new Error("Mesh coordinates exceed the supported range.");
      min[axis] = Math.min(min[axis]!, value);
      max[axis] = Math.max(max[axis]!, value);
    }
  }
  return { min, max };
}

/** Walk reachable nodes. Each scene is a forest, with a bounded traversal depth. */
export function visitStaticNodes(
  asset: StaticAsset,
  visit: (node: StaticNode, index: number, matrix: number[], depth: number) => void,
): void {
  const visited = new Set<number>();
  function walk(index: number, parentMatrix: number[], depth: number) {
    if (depth > 128 || visited.has(index)) throw new Error("Scene hierarchy contains a cycle, a shared child, or too many levels.");
    const node = atIndex(asset.nodes, index, "Node");
    const matrix = node.matrix ? multiply(parentMatrix, node.matrix) : parentMatrix;
    visited.add(index);
    visit(node, index, matrix, depth);
    for (const child of node.children) walk(child, matrix, depth + 1);
  }
  for (const index of asset.roots) walk(index, IDENTITY, 0);
}

export function inspectStaticAsset(asset: StaticAsset): { triangles: number; vertices: number; bounds: GltfBounds | null } {
  let triangles = 0;
  let vertices = 0;
  let bounds: GltfBounds | null = null;
  visitStaticNodes(asset, (node, _, matrix) => {
    if (node.mesh === undefined) return;
    const mesh = atIndex(asset.meshes, node.mesh, "Mesh");
    for (const primitive of mesh.primitives) {
      triangles += primitive.indices.length / 3;
      vertices += primitive.positions.length / 3;
      if (vertices * 3 + triangles * 3 > MAX_GEOMETRY_VALUES) {
        throw new Error("Instanced geometry exceeds the StudioCAD inspection limit.");
      }
      const box = triangleBounds(primitive.positions, matrix);
      if (!bounds) {
        bounds = box;
        continue;
      }
      for (let axis = 0; axis < 3; axis++) {
        bounds.min[axis] = Math.min(bounds.min[axis]!, box.min[axis]!);
        bounds.max[axis] = Math.max(bounds.max[axis]!, box.max[axis]!);
      }
    }
  });
  return { triangles, vertices, bounds };
}

function inlineBuffer(uri: string): Uint8Array {
  const match = /^data:(?:application\/(?:octet-stream|gltf-buffer))?;base64,(.*)$/i.exec(uri);
  if (!match) throw new Error("Only base64 glTF buffer data URIs are supported.");
  const raw = atob(match[1]!);
  return Uint8Array.from(raw, (character) => character.charCodeAt(0));
}

export interface StaticBufferSources {
  binary?: Uint8Array;
  files?: ReadonlyMap<string, Uint8Array>;
}

/** Resolve a companion file only from the user-supplied local file set. */
export function localGltfBufferName(uri: string): string {
  const path = decodeURIComponent(uri);
  if (/[\\:?#\u0000]/u.test(path) || path.startsWith("/") || path.split("/").includes("..")) {
    throw new Error(`Unsupported glTF buffer URI "${uri}".`);
  }
  const parts = path.split("/").filter((part) => part && part !== ".");
  if (parts.length === 0) throw new Error("Empty glTF buffer URI.");
  return parts.join("/");
}

export function readStaticGltf(text: string, sources: StaticBufferSources = {}): StaticAsset {
  if (text.length > MAX_GLTF_BYTES) throw new Error("glTF JSON exceeds the 32 MiB import limit.");
  const root = fields(JSON.parse(text), "glTF");
  const asset = fields(root.asset, "asset");
  if (asset.version !== "2.0" || (asset.minVersion !== undefined && asset.minVersion !== "2.0")) {
    throw new Error("StudioCAD supports glTF 2.0.");
  }
  const required = rows(root.extensionsRequired, "Required extensions");
  if (required.length > 0) throw new Error(`Unsupported required glTF extensions: ${required.join(", ")}.`);

  let bufferBytes = 0;
  const buffers = rows(root.buffers, "Buffers").map((entry, index) => {
    const row = fields(entry, "Buffer");
    const length = integer(row.byteLength, "Buffer byteLength");
    bufferBytes += length;
    if (bufferBytes > MAX_GLTF_BYTES) throw new Error("glTF buffers exceed the 32 MiB import limit.");
    const uri = row.uri;
    let data: Uint8Array | undefined;
    if (uri === undefined && index === 0) data = sources.binary;
    if (typeof uri === "string") {
      if (uri.startsWith("data:")) {
        data = inlineBuffer(uri);
      } else {
        const path = localGltfBufferName(uri);
        data = sources.files?.get(path);
      }
    }
    if (!data) throw new Error(`Missing glTF buffer ${typeof uri === "string" ? uri : index}. Select its companion file with the model.`);
    if (data.byteLength < length) throw new Error("glTF buffer is shorter than declared.");
    return data.subarray(0, length);
  });
  const views = rows(root.bufferViews, "Buffer views");
  const accessors = rows(root.accessors, "Accessors");
  let decodedValues = 0;

  function reserve(count: number) {
    decodedValues += count;
    if (decodedValues > MAX_GEOMETRY_VALUES) throw new Error("glTF exceeds the StudioCAD geometry limit.");
  }

  function readAccessor(value: unknown, kind: "vector" | "index"): number[] {
    const accessor = fields(atIndex(accessors, value, "Accessor"), "Accessor");
    const vector = kind === "vector";
    const count = integer(accessor.count, "Accessor count");
    const components = vector ? 3 : 1;
    if (count === 0 || accessor.type !== (vector ? "VEC3" : "SCALAR") || accessor.normalized || accessor.sparse !== undefined) {
      throw new Error("Unsupported glTF accessor shape, normalization or sparse storage.");
    }
    const component = integer(accessor.componentType, "Accessor component type");
    const size = component === 5126 || component === 5125 ? 4 : component === 5123 ? 2 : 1;
    if (vector ? component !== 5126 : ![5121, 5123, 5125].includes(component)) {
      throw new Error("Expected float positions/normals or unsigned integer indices.");
    }
    const view = fields(atIndex(views, accessor.bufferView, "Buffer view"), "Buffer view");
    const data = atIndex(buffers, view.buffer, "Buffer");
    const viewOffset = integer(view.byteOffset ?? 0, "Buffer view byte offset");
    const viewLength = integer(view.byteLength, "Buffer view byte length");
    const offset = integer(accessor.byteOffset ?? 0, "Accessor byte offset");
    const stride = integer(view.byteStride ?? size * components, "Buffer view byte stride");
    const first = viewOffset + offset;
    if (stride < size * components || stride % size !== 0 || first % size !== 0
      || viewOffset + viewLength > data.byteLength || offset + (count - 1) * stride + size * components > viewLength) {
      throw new Error("glTF accessor exceeds its buffer view or uses invalid alignment.");
    }
    reserve(count * components);
    const bytes = new DataView(data.buffer, data.byteOffset, data.byteLength);
    const result: number[] = [];
    for (let i = 0; i < count; i++) {
      const start = first + i * stride;
      if (vector) {
        for (let j = 0; j < 3; j++) result.push(finite(bytes.getFloat32(start + j * 4, true), "Vertex component"));
      } else {
        result.push(size === 1 ? bytes.getUint8(start) : size === 2 ? bytes.getUint16(start, true) : bytes.getUint32(start, true));
      }
    }
    return result;
  }

  const materials = rows(root.materials, "Materials").map((entry, index): StaticMaterial => {
    const row = fields(entry, "Material");
    const pbr = fields(row.pbrMetallicRoughness ?? {}, "Material PBR parameters");
    const color = pbr.baseColorFactor === undefined ? [1, 1, 1, 1] : tuple(pbr.baseColorFactor, 4, "Base color");
    return {
      name: name(row.name, `Material ${index + 1}`),
      baseColor: color.map((value) => factor(value, 1)) as GltfColor,
      metallic: factor(pbr.metallicFactor, 1),
      roughness: factor(pbr.roughnessFactor, 1),
      doubleSided: row.doubleSided === true,
    };
  });
  const meshes = rows(root.meshes, "Meshes").map((entry, index): StaticMesh => {
    const mesh = fields(entry, "Mesh");
    const primitives = rows(mesh.primitives, "Primitives").map((item): StaticPrimitive => {
      const primitive = fields(item, "Primitive");
      if ((primitive.mode ?? 4) !== 4) throw new Error("StudioCAD imports TRIANGLES primitives.");
      const attributes = fields(primitive.attributes, "Vertex attributes");
      const positions = readAccessor(attributes.POSITION, "vector");
      const vertexCount = positions.length / 3;
      let indices: number[];
      if (primitive.indices === undefined) {
        reserve(vertexCount);
        indices = Array.from({ length: vertexCount }, (_, i) => i);
      } else {
        indices = readAccessor(primitive.indices, "index");
      }
      if (indices.length % 3 !== 0 || indices.some((i) => i >= vertexCount)) throw new Error("Invalid triangle indices.");
      const normals = attributes.NORMAL === undefined ? undefined : readAccessor(attributes.NORMAL, "vector");
      if (normals && normals.length !== positions.length) throw new Error("Normals must match the position count.");
      if (primitive.material !== undefined) atIndex(materials, primitive.material, "Material");
      return { positions, indices, normals, material: primitive.material as number | undefined };
    });
    if (primitives.length === 0) throw new Error("A mesh requires at least one primitive.");
    return { name: name(mesh.name, `Mesh ${index + 1}`), primitives };
  });
  const nodeRows = rows(root.nodes, "Nodes");
  if (nodeRows.length > MAX_NODES) throw new Error("glTF exceeds the StudioCAD node limit.");
  const nodes = nodeRows.map((entry, index): StaticNode => {
    const node = fields(entry, "Node");
    if (node.mesh !== undefined) atIndex(meshes, node.mesh, "Mesh");
    return {
      name: name(node.name, `Node ${index + 1}`),
      children: rows(node.children, "Node children").map((child) => integer(child, "Child index")),
      mesh: node.mesh as number | undefined,
      matrix: nodeMatrix(node),
    };
  });
  const parents = new Set<number>();
  for (const node of nodes) {
    for (const child of node.children) {
      atIndex(nodes, child, "Child index");
      if (parents.has(child)) throw new Error("A glTF node cannot have multiple parents.");
      parents.add(child);
    }
  }
  const scenes = rows(root.scenes, "Scenes");
  const forest = nodes.flatMap((_, i) => parents.has(i) ? [] : [i]);
  let visited = 0;
  visitStaticNodes({ nodes, meshes, materials, roots: forest }, () => { visited++; });
  if (visited !== nodes.length) throw new Error("glTF node hierarchy contains a cycle.");
  const selected = scenes.length === 0 ? undefined : fields(atIndex(scenes, root.scene ?? 0, "Scene"), "Scene");
  const roots = selected ? rows(selected.nodes, "Scene roots").map((node) => {
    const i = integer(node, "Scene root");
    if (parents.has(i)) throw new Error("A scene root cannot have a parent.");
    return i;
  }) : forest;

  const result = { roots, nodes, meshes, materials };
  inspectStaticAsset(result);
  return result;
}

/** Validate the JSON-safe mesh representation when reopening a project. */
export function assertStaticAsset(value: unknown): asserts value is StaticAsset {
  const asset = fields(value, "Saved mesh asset");
  const nodes = rows(asset.nodes, "Saved nodes");
  const meshes = rows(asset.meshes, "Saved meshes");
  const materials = rows(asset.materials, "Saved materials");
  const roots = rows(asset.roots, "Saved roots");
  if (!["nodes", "meshes", "materials", "roots"].every((key) => Array.isArray(asset[key])) || nodes.length > MAX_NODES) {
    throw new Error("Invalid saved mesh asset.");
  }
  for (const entry of materials) {
    const material = fields(entry, "Saved material");
    if (typeof material.name !== "string" || typeof material.doubleSided !== "boolean") throw new Error("Invalid saved mesh material.");
    for (const value of tuple(material.baseColor, 4, "Saved material color")) factor(value, 1);
    factor(finite(material.metallic, "Metallic"), 1);
    factor(finite(material.roughness, "Roughness"), 1);
  }
  let values = 0;
  for (const entry of meshes) {
    const mesh = fields(entry, "Saved mesh");
    if (typeof mesh.name !== "string" || !Array.isArray(mesh.primitives) || !mesh.primitives.length) {
      throw new Error("Invalid saved mesh.");
    }
    for (const entry of mesh.primitives) {
      const primitive = fields(entry, "Saved triangle primitive");
      const { positions, indices, normals, material } = primitive;
      if (!Array.isArray(positions) || positions.length === 0 || positions.length % 3 !== 0
        || !Array.isArray(indices) || indices.length === 0 || indices.length % 3 !== 0
        || (normals !== undefined && (!Array.isArray(normals) || normals.length !== positions.length))) {
        throw new Error("Invalid saved triangle geometry.");
      }
      values += positions.length + indices.length + (normals?.length ?? 0);
      if (values > MAX_GEOMETRY_VALUES) throw new Error("Saved geometry exceeds the StudioCAD geometry limit.");
      for (const value of positions) finite(value, "Position");
      for (const value of normals ?? []) finite(value, "Normal");
      for (const index of indices) {
        if (integer(index, "Saved index") >= positions.length / 3) throw new Error("Saved triangle index is out of range.");
      }
      if (material !== undefined) atIndex(materials, material, "Saved material");
    }
  }
  const childIds = new Set<number>();
  for (const entry of nodes) {
    const node = fields(entry, "Saved node");
    if (typeof node.name !== "string" || !Array.isArray(node.children)) throw new Error("Invalid saved mesh node.");
    for (const child of node.children) {
      atIndex(nodes, child, "Saved child");
      if (childIds.has(child)) throw new Error("A saved mesh node cannot have multiple parents.");
      childIds.add(child);
    }
    nodeMatrix(node);
    if (node.mesh !== undefined) atIndex(meshes, node.mesh, "Saved mesh");
  }
  for (const root of roots) {
    atIndex(nodes, root, "Saved root");
    if (childIds.has(root as number)) throw new Error("A saved mesh root cannot have a parent.");
  }
  const typedAsset = value as StaticAsset;
  let visited = 0;
  const forest = nodes.flatMap((_, i) => childIds.has(i) ? [] : [i]);
  visitStaticNodes({ ...typedAsset, roots: forest }, () => { visited++; });
  if (visited !== nodes.length) throw new Error("Saved mesh hierarchy contains a cycle.");
  inspectStaticAsset(typedAsset);
}
