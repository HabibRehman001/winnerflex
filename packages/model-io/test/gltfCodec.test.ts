import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { defaultCodecRegistry } from "../src/codecRegistry.js";
import { convertModel } from "../src/converter.js";
import { readModelFile, writeModelFile } from "../src/gltfCodec.js";
import { inspectStaticAsset } from "../src/staticGltf.js";

const fixture = readFileSync("fixtures/triangle.gltf");

test("round-trips actual glTF and GLB with the same triangle and material", () => {
  const original = readModelFile("gltf", { data: fixture }).asset;
  for (const format of ["gltf", "glb"] as const) {
    const encoded = writeModelFile(format, original);
    const decoded = readModelFile(format, { data: encoded.data }).asset;
    assert.deepEqual(decoded, original);
    assert.equal(inspectStaticAsset(decoded).triangles, 1);
    assert.equal(defaultCodecRegistry.getReader(format)?.mode, "real");
  }
  const glb = writeModelFile("glb", original);
  assert.equal(glb.mimeType, "model/gltf-binary");
  assert.equal(new TextDecoder().decode(glb.data.subarray(0, 4)), "glTF");
  assert.equal(defaultCodecRegistry.getReader("skp")?.mode, "stub");
  assert.equal(defaultCodecRegistry.getReader("dwg")?.mode, "stub");
});

test("checks binary container boundaries and magic", () => {
  const source = readModelFile("gltf", { data: fixture }).asset;
  const { data } = writeModelFile("glb", source);
  assert.throws(() => readModelFile("glb", { data: data.slice(0, -1) }), /length/);
  const leadingChunk = data.slice();
  new DataView(leadingChunk.buffer).setUint32(16, 0, true);
  assert.throws(() => readModelFile("glb", { data: leadingChunk }), /start with a JSON chunk/);
  const invalidMagic = data.slice();
  invalidMagic[0] = 0;
  assert.throws(() => readModelFile("glb", { data: invalidMagic }), /GLB version 2/);
});

test("the converter separates real input bytes and path-only stub results", async () => {
  const result = await convertModel({
    inPath: "triangle.gltf", outPath: "triangle.glb", input: { data: fixture },
  });
  assert.ok(result.ok && !result.value.stub);
  assert.equal(inspectStaticAsset(readModelFile("glb", { data: result.value.output.data }).asset).triangles, 1);
  const stub = await convertModel({ inPath: "cabinet.skp", outPath: "cabinet.gltf", flags: { softEdges: true } });
  assert.ok(stub.ok && stub.value.stub);
  assert.equal(stub.value.optionsBitmask, 0x100);
});
