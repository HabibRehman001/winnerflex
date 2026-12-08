import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { inspectStaticAsset } from "@studiocad/model-io";
import { createEmptyDocument } from "../src/document.js";
import { buildDrawingMesh } from "../src/drawingMesh.js";
import { import3DIntoDocument } from "../src/generic3d.js";
import { addCabinetPlaceholder, addRoomPlaceholder, addWorktopPlaceholder } from "../src/placeholders.js";
import { createSceneGraph } from "../src/sceneGraph.js";

test("imports real geometry through the drawing entry point", async () => {
  const graph = createSceneGraph();
  const result = await import3DIntoDocument(createEmptyDocument(), graph, "triangle.gltf", {
    sourceText: readFileSync("fixtures/triangle.gltf", "utf8"),
  });
  assert.equal(result.ok, true);
  if (!result.ok) return;
  const { document, graph: imported } = result.value;
  assert.equal(graph.root.children.length, 0);
  assert.equal(imported.root.children[0]?.children[0]?.children[0]?.name, "Panel");
  assert.equal(inspectStaticAsset(buildDrawingMesh(document)).triangles, 1);
});

test("room, cabinet and worktop dimensions drive exportable solids", () => {
  const room = addRoomPlaceholder(createEmptyDocument(), createSceneGraph());
  const cabinet = addCabinetPlaceholder(room.document, room.graph, { widthMm: 450 });
  const worktop = addWorktopPlaceholder(cabinet.document, cabinet.graph);
  assert.equal(cabinet.object.dimensions?.widthMm, 450);
  assert.equal(cabinet.object.roomId, room.object.id);
  assert.equal(worktop.object.worktop?.thicknessMm, 38);
  assert.equal(inspectStaticAsset(buildDrawingMesh(worktop.document)).triangles, 36);
});
