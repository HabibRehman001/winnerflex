/**
 * Honest IFC export lite for CadShell.
 *
 * Emits a minimal IFC4 STEP file with:
 *   IfcWall, IfcDoor, IfcWindow, IfcFurnishingElement (axis-aligned / wall-aligned boxes)
 *
 * Not a full BIM mapper: no materials layers, no voids/openings graph depth,
 * no MEP, no IfcSpace boundaries, no property sets beyond Name/Description.
 * SKP / DWG remain stub elsewhere.
 *
 * Wall coordinate origin option (§11):
 *   - `min-corner` — shift so plan AABB min X/Y → (0,0)
 *   - `centroid` — shift so plan AABB centre → (0,0)
 *
 * Units: metres in IFC; CadScene is millimetres.
 */

import { getCadScene } from "./sceneStore.js";
import type { CadScene, SceneObject, Wall } from "./sceneTypes.js";
import { roomBounds } from "./demoKitchen.js";

export type IfcWallOriginMode = "min-corner" | "centroid";

export type IfcExportOptions = {
  /** IFC schema tag in HEADER FILE_SCHEMA. Default IFC4. */
  schema?: "IFC4" | "IFC2X3";
  /** Plan origin shift for wall coordinates. Default min-corner. */
  wallOrigin?: IfcWallOriginMode;
};

export type IfcExportSummary = {
  fileName: string;
  schema: "IFC4" | "IFC2X3";
  wallOrigin: IfcWallOriginMode;
  walls: number;
  doors: number;
  windows: number;
  furnishings: number;
  /** Honesty banner for UI toasts. */
  honesty: string;
};

const MM = 0.001;

const FURNISHING_KINDS = new Set([
  "cabinet",
  "island",
  "appliance",
  "hood",
  "worktop",
  "plinth",
  "skirting",
  "filler",
  "cornice",
  "lightPelmet",
  "niche",
  "mesh",
  "floorObject",
  "ceilingObject",
  "other",
]);

function safeName(scene: CadScene): string {
  return scene.projectName.replace(/\s+/g, "_") || "scene";
}

function ifcStr(s: string): string {
  const cleaned = s
    .replace(/\\/g, "\\\\")
    .replace(/'/g, "''")
    .replace(/[\r\n\t]/g, " ")
    .slice(0, 240);
  return `'${cleaned}'`;
}

function fmt(n: number): string {
  if (!Number.isFinite(n)) return "0.";
  const r = Math.round(n * 1e9) / 1e9;
  if (Object.is(r, -0)) return "0.";
  const s = String(r);
  return s.includes(".") ? s : `${s}.`;
}

function originOffset(
  scene: CadScene,
  mode: IfcWallOriginMode,
): { ox: number; oy: number } {
  const b = roomBounds(scene);
  if (mode === "centroid") {
    return {
      ox: (b.minX + b.maxX) / 2,
      oy: (b.minY + b.maxY) / 2,
    };
  }
  return { ox: b.minX, oy: b.minY };
}

class IfcBuilder {
  private next = 1;
  private readonly lines: string[] = [];

  id(): number {
    return this.next++;
  }

  emit(body: string): number {
    const id = this.id();
    this.lines.push(`#${id}=${body};`);
    return id;
  }

  data(): string {
    return this.lines.join("\n");
  }
}

function placeBox(
  b: IfcBuilder,
  ownerHistory: number,
  context: number,
  name: string,
  description: string,
  entity: "IFCWALL" | "IFCDOOR" | "IFCWINDOW" | "IFCFURNISHINGELEMENT",
  /** World metres: plan X, height Z, plan Y → IFC X,Y,Z with Z-up. */
  x: number,
  y: number,
  z: number,
  /** Local size metres (X along length/width, Y depth, Z height). */
  sx: number,
  sy: number,
  sz: number,
  rotYRad: number,
): number {
  const loc = b.emit(
    `IFCCARTESIANPOINT((${fmt(x)},${fmt(y)},${fmt(z)}))`,
  );
  const axis = b.emit(`IFCDIRECTION((0.,0.,1.))`);
  const ref = b.emit(
    `IFCDIRECTION((${fmt(Math.cos(rotYRad))},${fmt(Math.sin(rotYRad))},0.))`,
  );
  const place = b.emit(`IFCAXIS2PLACEMENT3D(#${loc},#${axis},#${ref})`);
  const local = b.emit(`IFCLOCALPLACEMENT($,#${place})`);

  const profilePlace = b.emit(
    `IFCAXIS2PLACEMENT2D(#${b.emit(`IFCCARTESIANPOINT((0.,0.))`)},$)`,
  );
  // Rectangle centered on local origin in XY; extrude +Z.
  const profile = b.emit(
    `IFCRECTANGLEPROFILEDEF(.AREA.,$,#${profilePlace},${fmt(sx)},${fmt(sy)})`,
  );
  const extrudeDir = b.emit(`IFCDIRECTION((0.,0.,1.))`);
  const solid = b.emit(
    `IFCEXTRUDEDAREASOLID(#${profile},#${b.emit(
      `IFCAXIS2PLACEMENT3D(#${b.emit(`IFCCARTESIANPOINT((0.,0.,0.))`)},$,$)`,
    )},#${extrudeDir},${fmt(sz)})`,
  );
  const shapeRep = b.emit(
    `IFCSHAPEREPRESENTATION(#${context},'Body','SweptSolid',(#${solid}))`,
  );
  const productShape = b.emit(
    `IFCPRODUCTDEFINITIONSHAPE($,$,(#${shapeRep}))`,
  );

  // IFC GlobalId is normally a 22-char compressed UUID; lite uses a seeded placeholder.
  const globalId = fakeGuid(`${entity}:${name}:${x}:${y}:${z}`);
  // IFCDOOR / IFCWINDOW carry OverallHeight, OverallWidth (metres) after Tag.
  const overall =
    entity === "IFCDOOR" || entity === "IFCWINDOW"
      ? `,${fmt(sz)},${fmt(sx)}`
      : "";

  return b.emit(
    `${entity}('${globalId}',#${ownerHistory},${ifcStr(name)},${ifcStr(
      description,
    )},$,#${local},#${productShape},$${overall})`,
  );
}

/** 22-char IFC-ish GlobalId (not a real IfcGloballyUniqueId encoder — lite). */
function fakeGuid(seed: string): string {
  const alphabet =
    "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz_$";
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  let out = "";
  let x = h >>> 0;
  for (let i = 0; i < 22; i++) {
    out += alphabet[x % 64]!;
    x = (Math.imul(x, 1664525) + 1013904223) >>> 0;
  }
  return out;
}

function wallProduct(
  b: IfcBuilder,
  ownerHistory: number,
  context: number,
  wall: Wall,
  ox: number,
  oy: number,
): number {
  const dx = wall.end.x - wall.start.x;
  const dy = wall.end.y - wall.start.y;
  const lenMm = Math.hypot(dx, dy);
  if (lenMm < 1) return -1;
  const ang = Math.atan2(dy, dx);
  const nx = -Math.sin(ang);
  const ny = Math.cos(ang);
  // Place at wall start, offset by half thickness into the wall body.
  const cx =
    (wall.start.x - ox + (lenMm / 2) * Math.cos(ang) + (wall.thickness / 2) * nx) *
    MM;
  const cy =
    (wall.start.y - oy + (lenMm / 2) * Math.sin(ang) + (wall.thickness / 2) * ny) *
    MM;
  return placeBox(
    b,
    ownerHistory,
    context,
    wall.name || wall.id,
    `Wall ${Math.round(lenMm)}×${Math.round(wall.thickness)}×${Math.round(wall.height)} mm`,
    "IFCWALL",
    cx,
    cy,
    0,
    lenMm * MM,
    wall.thickness * MM,
    wall.height * MM,
    ang,
  );
}

function objectProduct(
  b: IfcBuilder,
  ownerHistory: number,
  context: number,
  obj: SceneObject,
  ox: number,
  oy: number,
): number {
  let entity: "IFCDOOR" | "IFCWINDOW" | "IFCFURNISHINGELEMENT";
  if (obj.kind === "door") entity = "IFCDOOR";
  else if (obj.kind === "window") entity = "IFCWINDOW";
  else if (FURNISHING_KINDS.has(obj.kind)) entity = "IFCFURNISHINGELEMENT";
  else return -1;

  const rad = (obj.rotYDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  // Footprint centre in plan, then origin shift.
  const localCx = obj.width / 2;
  const localCy = obj.depth / 2;
  const wx = obj.x + localCx * cos - localCy * sin;
  const wy = obj.y + localCx * sin + localCy * cos;
  const x = (wx - ox) * MM;
  const y = (wy - oy) * MM;
  const z = obj.z * MM;

  const desc =
    obj.description ??
    `${obj.kind} ${Math.round(obj.width)}×${Math.round(obj.depth)}×${Math.round(obj.height)}`;

  return placeBox(
    b,
    ownerHistory,
    context,
    obj.name || obj.sku || obj.id,
    `${desc}${obj.sku ? ` [${obj.sku}]` : ""}`,
    entity,
    x,
    y,
    z,
    Math.max(obj.width, 1) * MM,
    Math.max(obj.depth, 1) * MM,
    Math.max(obj.height, 1) * MM,
    rad,
  );
}

/**
 * Build a minimal IFC4/IFC2X3 STEP document from CadScene solids.
 */
export function sceneToIfcLite(
  scene: CadScene = getCadScene(),
  options: IfcExportOptions = {},
): { content: string; summary: Omit<IfcExportSummary, "fileName"> } {
  const schema = options.schema ?? "IFC4";
  const wallOrigin = options.wallOrigin ?? "min-corner";
  const { ox, oy } = originOffset(scene, wallOrigin);

  const b = new IfcBuilder();

  // Shared infrastructure
  const app = b.emit(
    `IFCAPPLICATION($,${ifcStr("1.0")},${ifcStr("StudioCAD CadShell IFC lite")},${ifcStr("StudioCAD")})`,
  );
  const person = b.emit(`IFCPERSON($,${ifcStr("Designer")},$,$,$,$,$,$)`);
  const org = b.emit(`IFCORGANIZATION($,${ifcStr("StudioCAD")},$,$,$)`);
  const personOrg = b.emit(`IFCPERSONANDORGANIZATION(#${person},#${org},$)`);
  const ownerHistory = b.emit(
    `IFCOWNERHISTORY(#${personOrg},#${app},$,.ADDED.,$,$,$,0)`,
  );

  // Prefer metre as project unit — geometry already in metres.
  const siMetre = b.emit(`IFCSIUNIT(*,.LENGTHUNIT.,$,.METRE.)`);
  const units = b.emit(`IFCUNITASSIGNMENT((#${siMetre}))`);

  const worldOrigin = b.emit(`IFCCARTESIANPOINT((0.,0.,0.))`);
  const worldAxis = b.emit(`IFCDIRECTION((0.,0.,1.))`);
  const worldRef = b.emit(`IFCDIRECTION((1.,0.,0.))`);
  const worldPlace = b.emit(
    `IFCAXIS2PLACEMENT3D(#${worldOrigin},#${worldAxis},#${worldRef})`,
  );
  const ctx = b.emit(
    `IFCGEOMETRICREPRESENTATIONCONTEXT(${ifcStr("Model")},${ifcStr(
      "Model",
    )},3,1.E-5,#${worldPlace},$)`,
  );
  const bodyCtx = b.emit(
    `IFCGEOMETRICREPRESENTATIONSUBCONTEXT(${ifcStr("Body")},${ifcStr(
      "Model",
    )},*,*,*,*,#${ctx},$,.MODEL_VIEW.,$)`,
  );

  const project = b.emit(
    `IFCPROJECT('${fakeGuid(scene.projectName)}',#${ownerHistory},${ifcStr(
      scene.projectName,
    )},${ifcStr(
      "StudioCAD IFC lite — walls/doors/windows/box furnishings only; not full BIM",
    )},$,$,$,(#${ctx}),#${units})`,
  );

  const sitePlace = b.emit(`IFCLOCALPLACEMENT($,#${worldPlace})`);
  const site = b.emit(
    `IFCSITE('${fakeGuid("site")}',#${ownerHistory},${ifcStr(
      "Site",
    )},$,$,#${sitePlace},$,$,.ELEMENT.,$,$,$,$,$)`,
  );
  const bldgPlace = b.emit(
    `IFCLOCALPLACEMENT(#${sitePlace},#${worldPlace})`,
  );
  const building = b.emit(
    `IFCBUILDING('${fakeGuid("building")}',#${ownerHistory},${ifcStr(
      scene.roomName || "Building",
    )},$,$,#${bldgPlace},$,$,.ELEMENT.,$,$,$)`,
  );
  const storeyPlace = b.emit(
    `IFCLOCALPLACEMENT(#${bldgPlace},#${worldPlace})`,
  );
  const storey = b.emit(
    `IFCBUILDINGSTOREY('${fakeGuid("storey")}',#${ownerHistory},${ifcStr(
      "Level 0",
    )},$,$,#${storeyPlace},$,$,.ELEMENT.,0.)`,
  );

  b.emit(`IFCRELAGGREGATES('${fakeGuid("rel-p")}',#${ownerHistory},$,$,#${project},(#${site}))`);
  b.emit(`IFCRELAGGREGATES('${fakeGuid("rel-s")}',#${ownerHistory},$,$,#${site},(#${building}))`);
  b.emit(
    `IFCRELAGGREGATES('${fakeGuid("rel-b")}',#${ownerHistory},$,$,#${building},(#${storey}))`,
  );

  const productIds: number[] = [];
  let walls = 0;
  let doors = 0;
  let windows = 0;
  let furnishings = 0;

  for (const wall of scene.walls) {
    const id = wallProduct(b, ownerHistory, bodyCtx, wall, ox, oy);
    if (id > 0) {
      productIds.push(id);
      walls += 1;
    }
  }

  for (const obj of scene.objects) {
    if (obj.kind === "annotation") continue;
    const id = objectProduct(b, ownerHistory, bodyCtx, obj, ox, oy);
    if (id <= 0) continue;
    productIds.push(id);
    if (obj.kind === "door") doors += 1;
    else if (obj.kind === "window") windows += 1;
    else furnishings += 1;
  }

  if (productIds.length > 0) {
    b.emit(
      `IFCRELCONTAINEDINSPATIALSTRUCTURE('${fakeGuid(
        "rel-c",
      )}',#${ownerHistory},$,$,(${productIds.map((id) => `#${id}`).join(",")}),#${storey})`,
    );
  }

  const stamp = new Date().toISOString().replace(/\.\d{3}Z$/, "");
  const header = [
    "ISO-10303-21;",
    "HEADER;",
    "FILE_DESCRIPTION(('ViewDefinition [CoordinationView_V2.0]','StudioCAD IFC lite — not full BIM'),'2;1');",
    `FILE_NAME(${ifcStr(`${safeName(scene)}.ifc`)},'${stamp}',(${ifcStr(
      "StudioCAD",
    )}),(${ifcStr("StudioCAD")}),${ifcStr("StudioCAD CadShell")},${ifcStr(
      "StudioCAD IFC lite",
    )},'');`,
    `FILE_SCHEMA(('${schema}'));`,
    "ENDSEC;",
    "DATA;",
  ].join("\n");

  const content = `${header}\n${b.data()}\nENDSEC;\nEND-ISO-10303-21;\n`;

  return {
    content,
    summary: {
      schema,
      wallOrigin,
      walls,
      doors,
      windows,
      furnishings,
      honesty:
        "IFC lite only (walls/doors/windows/box articles) — not a full BIM mapper; SKP/DWG stub",
    },
  };
}

export function exportSceneIfc(
  options: IfcExportOptions = {},
  scene: CadScene = getCadScene(),
): IfcExportSummary {
  const { content, summary } = sceneToIfcLite(scene, options);
  const fileName = `${safeName(scene)}.ifc`;
  const blob = new Blob([content], { type: "application/x-step" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  a.click();
  URL.revokeObjectURL(url);
  return { fileName, ...summary };
}

/** Prompt for wall-origin mode then download IFC. */
export function exportSceneIfcWithOriginPrompt(
  scene: CadScene = getCadScene(),
): IfcExportSummary | null {
  const useCentroid = window.confirm(
    "IFC wall coordinates\n\n" +
      "OK = origin at room centroid\n" +
      "Cancel = origin at plan min-corner (default)\n\n" +
      "Honesty: lite IFC (IfcWall / IfcDoor / IfcWindow / IfcFurnishingElement boxes) — not full BIM.",
  );
  return exportSceneIfc(
    { wallOrigin: useCentroid ? "centroid" : "min-corner", schema: "IFC4" },
    scene,
  );
}
