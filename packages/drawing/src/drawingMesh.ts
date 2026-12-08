import type { StaticAsset, StaticPrimitive } from "@studiocad/model-io";
import type { DocumentModel, SceneObject } from "./document.js";

const MM_PER_METRE = 1000;

function rectangle(width: number, depth: number) {
  return [{ x: 0, y: 0 }, { x: width, y: 0 }, { x: width, y: depth }, { x: 0, y: depth }];
}

/** Extrude a simple convex outline in the X/Z plane. */
function extrude(outline: Array<{ x: number; y: number }>, height: number): StaticPrimitive {
  const signedArea = outline.reduce((area, point, i) => {
    const next = outline[(i + 1) % outline.length]!;
    return area + point.x * next.y - next.x * point.y;
  }, 0);
  if (outline.length < 3 || height <= 0 || !Number.isFinite(signedArea) || signedArea === 0) {
    throw new Error("A solid requires a nondegenerate outline and positive height.");
  }
  const points = signedArea > 0 ? outline : [...outline].reverse();
  const positions = [0, height].flatMap((y) =>
    points.flatMap((point) => [point.x, y, point.y].map((value) => value / MM_PER_METRE)),
  );
  const n = points.length;
  const indices: number[] = [];
  for (let i = 1; i < n - 1; i++) indices.push(0, i, i + 1, n, n + i + 1, n + i);
  for (let a = 0; a < n; a++) {
    const b = (a + 1) % n;
    indices.push(a, n + a, n + b, a, n + b, b);
  }
  return { positions, indices, material: 0 };
}

function geometryFor(object: SceneObject): StaticPrimitive | undefined {
  if (object.kind === "worktop" && object.worktop) {
    return extrude(object.worktop.outlineMm, object.worktop.thicknessMm);
  }
  if ((object.kind === "room" || object.kind === "cabinet") && object.dimensions) {
    const { widthMm, depthMm, heightMm } = object.dimensions;
    return extrude(rectangle(widthMm, depthMm), object.kind === "room" ? 20 : heightMm);
  }
  return undefined;
}

function appendAsset(target: StaticAsset, source: StaticAsset): number[] {
  const nodeOffset = target.nodes.length;
  const meshOffset = target.meshes.length;
  const materialOffset = target.materials.length;
  target.materials.push(...source.materials);
  for (const mesh of source.meshes) {
    target.meshes.push({
      ...mesh,
      primitives: mesh.primitives.map((primitive) => ({
        ...primitive,
        material: primitive.material === undefined ? undefined : materialOffset + primitive.material,
      })),
    });
  }
  for (const node of source.nodes) {
    target.nodes.push({
      ...node,
      children: node.children.map((child) => nodeOffset + child),
      mesh: node.mesh === undefined ? undefined : meshOffset + node.mesh,
    });
  }
  return source.roots.map((root) => nodeOffset + root);
}

export function buildDrawingMesh(doc: DocumentModel): StaticAsset {
  const asset: StaticAsset = { roots: [], nodes: [], meshes: [], materials: [] };
  let surface: number | undefined;
  for (const object of doc.objects) {
    const primitive = geometryFor(object);
    if (!primitive && !object.meshAsset) continue;

    const node: StaticAsset["nodes"][number] = { name: object.name, children: [] };
    const { x, y, z } = object.transform;
    if (x || y || z) node.matrix = [
      1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0,
      x / MM_PER_METRE, y / MM_PER_METRE, z / MM_PER_METRE, 1,
    ];
    if (primitive) {
      if (surface === undefined) {
        surface = asset.materials.length;
        asset.materials.push({
          name: "StudioCAD surface", baseColor: [0.62, 0.67, 0.64, 1],
          metallic: 0, roughness: 0.8, doubleSided: false,
        });
      }
      primitive.material = surface;
      node.mesh = asset.meshes.length;
      asset.meshes.push({ name: object.name, primitives: [primitive] });
    }
    if (object.meshAsset) node.children = appendAsset(asset, object.meshAsset);
    asset.roots.push(asset.nodes.push(node) - 1);
  }
  return asset;
}
