import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { inspectStaticAsset, readStaticGltf } from "../src/staticGltf.js";

const fixture = readFileSync("fixtures/triangle.gltf", "utf8");
const model = () => JSON.parse(fixture);

test("decodes buffers, nested transforms and scalar material", () => {
  const asset = readStaticGltf(fixture);
  assert.deepEqual(asset.roots, [0]);
  assert.deepEqual(asset.nodes[0]?.children, [1]);
  assert.deepEqual(asset.meshes[0]?.primitives[0]?.indices, [0, 1, 2]);
  assert.equal(asset.materials[0]?.name, "Sage");
  assert.deepEqual(inspectStaticAsset(asset), {
    triangles: 1,
    vertices: 3,
    bounds: { min: [1, 2, 0], max: [2, 3, 0] },
  });
});

test("rejects malformed buffer ranges, indices, cycles and required extensions", () => {
  const short = model();
  short.bufferViews[0].byteLength = 12;
  assert.throws(() => readStaticGltf(JSON.stringify(short)), /buffer view/);
  const cyclic = model();
  cyclic.nodes[1].children = [0];
  assert.throws(() => readStaticGltf(JSON.stringify(cyclic)), /cycle/);
  const unsupported = model();
  unsupported.extensionsRequired = ["KHR_draco_mesh_compression"];
  assert.throws(() => readStaticGltf(JSON.stringify(unsupported)), /Unsupported required/);
  const badIndex = model();
  const bytes = Buffer.from(badIndex.buffers[0].uri.split(",")[1], "base64");
  bytes.writeUInt16LE(3, 40);
  badIndex.buffers[0].uri = "data:application/gltf-buffer;base64," + bytes.toString("base64");
  assert.throws(() => readStaticGltf(JSON.stringify(badIndex)), /triangle indices/);
});

test("uses only explicitly supplied local companion buffers", () => {
  const document = model();
  const data = Buffer.from(document.buffers[0].uri.split(",")[1], "base64");
  document.buffers[0].uri = "./mesh%20data.bin";
  const text = JSON.stringify(document);
  assert.throws(() => readStaticGltf(text), /Missing glTF buffer/);
  assert.equal(inspectStaticAsset(readStaticGltf(text, { files: new Map([["mesh data.bin", data]]) })).triangles, 1);
  document.buffers[0].uri = "https://example.test/mesh.bin";
  assert.throws(() => readStaticGltf(JSON.stringify(document)), /Unsupported glTF buffer URI/);
});
