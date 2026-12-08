import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
  addRoomPlaceholder, createDecorWithDefaults, createEmptyDocument,
  createSceneGraph, import3DIntoDocument,
} from "@studiocad/drawing";
import { captureWorkspace, restoreWorkspace } from "../src/workspaceSnapshot.js";
import { addOfferLine, createEmptyOffer, updateTotalDiscount } from "@studiocad/pricing";
import { createProjectManager, PROJECT_SCHEMA_VERSION } from "@studiocad/project";

test("round-trips complete workspace with meshes, offer methods and catalog identity", async () => {
  const projects = createProjectManager();
  const session = projects.open(8);
  assert.equal(session.ok, true);
  if (!session.ok) return;
  const project = session.value;
  const room = addRoomPlaceholder(createEmptyDocument(), createSceneGraph(), { widthMm: 4200 });
  const mesh = await import3DIntoDocument(room.document, room.graph, "triangle.gltf", {
    sourceText: readFileSync("fixtures/triangle.gltf", "utf8"),
  });
  assert.equal(mesh.ok, true);
  if (!mesh.ok) return;
  const decor = createDecorWithDefaults(4);
  decor.articleCode = "A-900";
  decor.roomId = room.object.id;
  decor.finish = "Oak";
  decor.grip.setPosition(100, 200, 300);
  const offer = createEmptyOffer();
  addOfferLine(offer, { articleCode: decor.articleCode, qty: 2, unitPrice: 100, discountPct: 10 });
  updateTotalDiscount(offer, 20);
  project.workspace = captureWorkspace(project.activeAlternativeId, mesh.value.document, mesh.value.graph, [decor], offer, 7, [
    { id: "vendor-a900", code: decor.articleCode, name: "Oak drawer", supplierId: "vendor" },
  ]);
  const text = projects.serialize(project);
  assert.equal(JSON.parse(text).schemaVersion, PROJECT_SCHEMA_VERSION);
  const target = createProjectManager();
  const opened = target.deserialize(text, { activate: false });
  assert.equal(opened.ok, true);
  assert.equal(target.getCurrent(), undefined);
  if (!opened.ok || !opened.value.workspace) return assert.fail("Workspace was not restored.");
  const saved = restoreWorkspace(opened.value.workspace);
  assert.equal(saved.document.objects[0]?.dimensions?.widthMm, 4200);
  assert.deepEqual(saved.document.objects[1]?.meshAsset?.meshes[0]?.primitives[0]?.indices, [0, 1, 2]);
  assert.equal(saved.scene.root.children.length, 2);
  assert.deepEqual(saved.decors[0]?.grip.getPosition(), { x: 100, y: 200, z: 300 });
  assert.equal(saved.decors[0]?.roomId, room.object.id);
  assert.equal(saved.offer.grandTotal, 192);
  assert.equal(saved.articles[0]?.id, "vendor-a900");
  assert.equal(opened.value.workspace.catalog.supplierKey, 7);
  addOfferLine(saved.offer, { articleCode: "NEW", qty: 1, unitPrice: 50, discountPct: 0 });
  assert.equal(saved.offer.grandTotal, 252);
});

test("legacy project migration and bad versions keep manager state consistent", async () => {
  const projects = createProjectManager();
  const result = projects.deserialize(readFileSync("fixtures/legacy.scproj", "utf8"));
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.value.description, "Legacy kitchen");
  assert.equal(result.value.milieus[0]?.isDirty(), false);
  assert.equal(result.value.activeAlternativeId, "alt-1");
  assert.equal(result.value.workspace, undefined);
  assert.equal((await projects.saveCurrentProject()).skipped, true);
  const invalid = projects.deserialize('{"number":8,"schemaVersion":999}');
  assert.equal(invalid.ok, false);
  if (!invalid.ok) assert.match(invalid.error, /Unsupported .scproj schema version/);
  assert.equal(projects.getCurrent(), result.value);
  assert.equal(projects.nextProjectNumber(), 13);
});

test("workspace validation rejects corrupt shapes before activation", () => {
  const manager = createProjectManager();
  const result = manager.open(1);
  if (!result.ok) return assert.fail(result.error);
  const project = result.value;
  const room = addRoomPlaceholder(createEmptyDocument(), createSceneGraph());
  const workspace = captureWorkspace("alt-1", room.document, room.graph, [], createEmptyOffer(), 0, []);
  project.workspace = workspace;
  const copy = JSON.parse(manager.serialize(project));
  copy.workspace.document.objects[0].dimensions.heightMm = -1;
  const parsed = manager.deserialize(JSON.stringify(copy), { activate: false });
  if (!parsed.ok || !parsed.value.workspace) return assert.fail("The project envelope should parse.");
  assert.throws(() => restoreWorkspace(parsed.value.workspace!), /drawing dimensions/);
  assert.equal(manager.getCurrent(), project);
});
