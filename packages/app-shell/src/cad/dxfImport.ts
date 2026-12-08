/**
 * DXF import lite — ASCII R12-ish LINE / LWPOLYLINE / POLYLINE → segments.
 *
 * Honesty: not DWG, not full AutoCAD entity set, not binary DXF, not
 * blocks/INSERT/3DFACE/ARC/SPLINE. Intended for simple plan underlays and
 * wall outlines that round-trip with CadShell's plan DXF export.
 */

export type Vec2 = { x: number; y: number };

export const MAX_DXF_IMPORT_BYTES = 8 * 1024 * 1024;

export const DXF_IMPORT_HONESTY =
  "ASCII DXF lite (LINE / LWPOLYLINE / POLYLINE) only — not DWG, binary DXF, or full AutoCAD.";

export type DxfImportMode = "walls" | "underlay";

export type DxfSegment = {
  start: Vec2;
  end: Vec2;
  layer: string;
};

export type DxfPolyline = {
  points: Vec2[];
  closed: boolean;
  layer: string;
};

export type DxfParseResult = {
  segments: DxfSegment[];
  polylines: DxfPolyline[];
  warnings: string[];
  acadVer: string | null;
  /** $INSUNITS group 70 when present (4 = mm). */
  insUnits: number | null;
  entityCounts: {
    line: number;
    lwpolyline: number;
    polyline: number;
    skipped: number;
  };
};

type DxfPair = { code: number; value: string };

function isBinaryDxf(buf: ArrayBuffer): boolean {
  if (buf.byteLength < 22) return false;
  const head = new Uint8Array(buf, 0, Math.min(64, buf.byteLength));
  // AutoCAD binary DXF magic: "AutoCAD Binary DXF\r\n\x1a\x00"
  const magic = "AutoCAD Binary DXF";
  for (let i = 0; i < magic.length; i++) {
    if (head[i] !== magic.charCodeAt(i)) return false;
  }
  return true;
}

/** Split ASCII DXF into code/value pairs (tolerant of blank lines). */
export function tokenizeDxf(text: string): DxfPair[] {
  const raw = text.replace(/^\uFEFF/, "").split(/\r\n|\n|\r/);
  const pairs: DxfPair[] = [];
  let i = 0;
  while (i < raw.length) {
    const codeLine = raw[i]?.trim() ?? "";
    i += 1;
    if (codeLine === "" && i >= raw.length) break;
    const code = Number.parseInt(codeLine, 10);
    if (!Number.isFinite(code)) {
      // Skip orphan noise lines (comments / stray text).
      continue;
    }
    const value = i < raw.length ? (raw[i] ?? "") : "";
    i += 1;
    pairs.push({ code, value: value.replace(/\r$/, "") });
  }
  return pairs;
}

function num(value: string): number | null {
  const n = Number.parseFloat(value.trim());
  return Number.isFinite(n) ? n : null;
}

function layerName(value: string): string {
  const t = value.trim();
  return t.length > 0 ? t : "0";
}

type OpenEntity =
  | {
      type: "LINE";
      layer: string;
      x1: number | null;
      y1: number | null;
      x2: number | null;
      y2: number | null;
    }
  | {
      type: "LWPOLYLINE";
      layer: string;
      closed: boolean;
      points: Vec2[];
      pendingX: number | null;
    }
  | {
      type: "POLYLINE";
      layer: string;
      closed: boolean;
      points: Vec2[];
    }
  | {
      type: "VERTEX";
      layer: string;
      x: number | null;
      y: number | null;
    }
  | { type: "SKIP"; name: string };

function flushEntity(
  ent: OpenEntity | null,
  out: DxfParseResult,
  polyStack: Extract<OpenEntity, { type: "POLYLINE" }> | null,
): Extract<OpenEntity, { type: "POLYLINE" }> | null {
  if (!ent) return polyStack;

  if (ent.type === "LINE") {
    if (
      ent.x1 != null &&
      ent.y1 != null &&
      ent.x2 != null &&
      ent.y2 != null
    ) {
      const len = Math.hypot(ent.x2 - ent.x1, ent.y2 - ent.y1);
      if (len >= 1) {
        out.segments.push({
          start: { x: ent.x1, y: ent.y1 },
          end: { x: ent.x2, y: ent.y2 },
          layer: ent.layer,
        });
        out.entityCounts.line += 1;
      } else {
        out.entityCounts.skipped += 1;
      }
    } else {
      out.entityCounts.skipped += 1;
      out.warnings.push("Skipped incomplete LINE entity");
    }
    return polyStack;
  }

  if (ent.type === "LWPOLYLINE") {
    if (ent.pendingX != null) {
      out.warnings.push("LWPOLYLINE vertex missing Y; dropped last X");
    }
    if (ent.points.length >= 2) {
      out.polylines.push({
        points: ent.points.map((p) => ({ x: p.x, y: p.y })),
        closed: ent.closed,
        layer: ent.layer,
      });
      out.entityCounts.lwpolyline += 1;
    } else {
      out.entityCounts.skipped += 1;
    }
    return polyStack;
  }

  if (ent.type === "VERTEX") {
    if (!polyStack) {
      out.entityCounts.skipped += 1;
      out.warnings.push("VERTEX outside POLYLINE ignored");
      return null;
    }
    if (ent.x != null && ent.y != null) {
      polyStack.points.push({ x: ent.x, y: ent.y });
    }
    return polyStack;
  }

  if (ent.type === "POLYLINE") {
    // Should only flush via SEQEND; if we hit another entity, close it.
    if (ent.points.length >= 2) {
      out.polylines.push({
        points: ent.points.map((p) => ({ x: p.x, y: p.y })),
        closed: ent.closed,
        layer: ent.layer,
      });
      out.entityCounts.polyline += 1;
    } else {
      out.entityCounts.skipped += 1;
    }
    return null;
  }

  if (ent.type === "SKIP") {
    out.entityCounts.skipped += 1;
  }
  return polyStack;
}

/**
 * Parse ASCII DXF text into LINE segments and polylines.
 * Reads HEADER ($ACADVER / $INSUNITS) and ENTITIES only.
 */
export function parseDxfAscii(text: string): DxfParseResult {
  const out: DxfParseResult = {
    segments: [],
    polylines: [],
    warnings: [],
    acadVer: null,
    insUnits: null,
    entityCounts: { line: 0, lwpolyline: 0, polyline: 0, skipped: 0 },
  };

  const pairs = tokenizeDxf(text);
  if (pairs.length < 4) {
    out.warnings.push("DXF appears empty or truncated");
    return out;
  }

  let section: string | null = null;
  let inEntities = false;
  let open: OpenEntity | null = null;
  let polyStack: Extract<OpenEntity, { type: "POLYLINE" }> | null = null;
  let headerVar: string | null = null;
  const knownSkip = new Set([
    "CIRCLE",
    "ARC",
    "TEXT",
    "MTEXT",
    "POINT",
    "SOLID",
    "INSERT",
    "DIMENSION",
    "SPLINE",
    "ELLIPSE",
    "HATCH",
    "3DFACE",
    "ATTRIB",
    "ATTDEF",
    "VIEWPORT",
  ]);

  for (let i = 0; i < pairs.length; i++) {
    const { code, value } = pairs[i]!;
    const v = value.trim();

    if (code === 0 && v === "SECTION") {
      polyStack = flushEntity(open, out, polyStack);
      open = null;
      section = null;
      continue;
    }
    if (code === 2 && section === null && !inEntities) {
      section = v.toUpperCase();
      if (section === "ENTITIES") inEntities = true;
      continue;
    }
    if (code === 0 && v === "ENDSEC") {
      polyStack = flushEntity(open, out, polyStack);
      open = null;
      if (section === "ENTITIES") inEntities = false;
      section = null;
      continue;
    }
    if (code === 0 && v === "EOF") {
      polyStack = flushEntity(open, out, polyStack);
      open = null;
      polyStack = flushEntity(polyStack, out, null);
      break;
    }

    // HEADER vars
    if (section === "HEADER") {
      if (code === 9) {
        headerVar = v.toUpperCase();
        continue;
      }
      if (headerVar === "$ACADVER" && code === 1) {
        out.acadVer = v;
        headerVar = null;
        continue;
      }
      if (headerVar === "$INSUNITS" && code === 70) {
        const u = Number.parseInt(v, 10);
        out.insUnits = Number.isFinite(u) ? u : null;
        headerVar = null;
        continue;
      }
      continue;
    }

    if (!inEntities) continue;

    if (code === 0) {
      const name = v.toUpperCase();
      if (name === "SEQEND") {
        // Close POLYLINE
        if (open?.type === "VERTEX") {
          polyStack = flushEntity(open, out, polyStack);
          open = null;
        }
        if (polyStack) {
          if (polyStack.points.length >= 2) {
            out.polylines.push({
              points: polyStack.points.map((p) => ({ x: p.x, y: p.y })),
              closed: polyStack.closed,
              layer: polyStack.layer,
            });
            out.entityCounts.polyline += 1;
          } else {
            out.entityCounts.skipped += 1;
          }
          polyStack = null;
        }
        open = null;
        continue;
      }

      polyStack = flushEntity(open, out, polyStack);
      open = null;

      if (name === "LINE") {
        open = {
          type: "LINE",
          layer: "0",
          x1: null,
          y1: null,
          x2: null,
          y2: null,
        };
      } else if (name === "LWPOLYLINE") {
        open = {
          type: "LWPOLYLINE",
          layer: "0",
          closed: false,
          points: [],
          pendingX: null,
        };
      } else if (name === "POLYLINE") {
        polyStack = {
          type: "POLYLINE",
          layer: "0",
          closed: false,
          points: [],
        };
        open = null;
      } else if (name === "VERTEX") {
        open = { type: "VERTEX", layer: polyStack?.layer ?? "0", x: null, y: null };
      } else if (knownSkip.has(name) || name === "ENDSEC" || name === "SECTION") {
        if (knownSkip.has(name)) {
          open = { type: "SKIP", name };
        }
      } else if (name) {
        open = { type: "SKIP", name };
        if (out.warnings.length < 12) {
          out.warnings.push(`Skipped unsupported entity ${name}`);
        }
      }
      continue;
    }

    if (polyStack && !open) {
      if (code === 8) polyStack.layer = layerName(value);
      if (code === 70) {
        const flags = Number.parseInt(v, 10) || 0;
        polyStack.closed = (flags & 1) === 1;
      }
      continue;
    }

    if (!open) continue;

    if (open.type === "LINE") {
      if (code === 8) open.layer = layerName(value);
      else if (code === 10) open.x1 = num(value);
      else if (code === 20) open.y1 = num(value);
      else if (code === 11) open.x2 = num(value);
      else if (code === 21) open.y2 = num(value);
    } else if (open.type === "LWPOLYLINE") {
      if (code === 8) open.layer = layerName(value);
      else if (code === 70) {
        const flags = Number.parseInt(v, 10) || 0;
        open.closed = (flags & 1) === 1;
      } else if (code === 10) {
        open.pendingX = num(value);
      } else if (code === 20) {
        const y = num(value);
        if (open.pendingX != null && y != null) {
          open.points.push({ x: open.pendingX, y });
        }
        open.pendingX = null;
      }
    } else if (open.type === "VERTEX") {
      if (code === 8) open.layer = layerName(value);
      else if (code === 10) open.x = num(value);
      else if (code === 20) open.y = num(value);
    }
  }

  polyStack = flushEntity(open, out, polyStack);
  flushEntity(polyStack, out, null);

  if (
    out.segments.length === 0 &&
    out.polylines.length === 0 &&
    out.warnings.length === 0
  ) {
    out.warnings.push("No LINE / LWPOLYLINE / POLYLINE entities found");
  }

  if (out.insUnits != null && out.insUnits !== 4 && out.insUnits !== 0) {
    out.warnings.push(
      `$INSUNITS=${out.insUnits} (CadShell assumes millimetres; coordinates imported as-is)`,
    );
  }

  return out;
}

/** Expand polylines into edge segments (closed loops include closing edge). */
export function dxfPolylinesToSegments(
  polylines: readonly DxfPolyline[],
): DxfSegment[] {
  const segs: DxfSegment[] = [];
  for (const pl of polylines) {
    const pts = pl.points;
    if (pts.length < 2) continue;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i]!;
      const b = pts[i + 1]!;
      if (Math.hypot(b.x - a.x, b.y - a.y) < 1) continue;
      segs.push({ start: { ...a }, end: { ...b }, layer: pl.layer });
    }
    if (pl.closed) {
      const a = pts[pts.length - 1]!;
      const b = pts[0]!;
      if (Math.hypot(b.x - a.x, b.y - a.y) >= 1) {
        segs.push({ start: { ...a }, end: { ...b }, layer: pl.layer });
      }
    }
  }
  return segs;
}

export function allDxfSegments(parsed: DxfParseResult): DxfSegment[] {
  return [...parsed.segments, ...dxfPolylinesToSegments(parsed.polylines)];
}

/** Heuristic: WALLS / WALL / 0 / DEFPOINTS → wall-ish; else annotation-ish. */
export function layerSuggestsWall(layer: string): boolean {
  const L = layer.trim().toUpperCase();
  if (!L || L === "0" || L === "DEFPOINTS") return true;
  if (L === "WALLS" || L === "WALL" || L.startsWith("WALL")) return true;
  if (L.includes("ROOM") || L.includes("SHELL")) return true;
  return false;
}

export function layerSuggestsUnderlay(layer: string): boolean {
  const L = layer.trim().toUpperCase();
  return (
    L === "ANNOTATIONS" ||
    L === "DIMENSIONS" ||
    L === "INSTALL" ||
    L === "PIPES" ||
    L === "SECTIONS" ||
    L.startsWith("ANN") ||
    L.includes("UNDERLAY") ||
    L.includes("GUIDE")
  );
}

export type DxfImportPlan = {
  wallSegments: DxfSegment[];
  underlayPolylines: DxfPolyline[];
  underlaySegments: DxfSegment[];
};

/**
 * Route parsed geometry into walls vs underlay based on mode.
 * - walls: every usable segment → wall
 * - underlay: polylines stay as strokes; lone LINEs as 2-pt strokes
 */
export function planDxfImport(
  parsed: DxfParseResult,
  mode: DxfImportMode,
): DxfImportPlan {
  if (mode === "walls") {
    return {
      wallSegments: allDxfSegments(parsed),
      underlayPolylines: [],
      underlaySegments: [],
    };
  }

  // underlay
  const underlayPolylines = parsed.polylines.map((pl) => ({
    points: pl.points.map((p) => ({ x: p.x, y: p.y })),
    closed: pl.closed,
    layer: pl.layer,
  }));
  // Closed underlay: append closing edge into the stroke for visibility
  for (const pl of underlayPolylines) {
    if (pl.closed && pl.points.length >= 2) {
      const first = pl.points[0]!;
      const last = pl.points[pl.points.length - 1]!;
      if (Math.hypot(first.x - last.x, first.y - last.y) >= 1) {
        pl.points = [...pl.points, { ...first }];
      }
    }
  }
  return {
    wallSegments: [],
    underlayPolylines,
    underlaySegments: parsed.segments,
  };
}

export async function parseDxfFile(file: File): Promise<
  | { ok: true; parsed: DxfParseResult; fileName: string }
  | { ok: false; error: string }
> {
  if (file.size > MAX_DXF_IMPORT_BYTES) {
    return {
      ok: false,
      error: `DXF exceeds ${MAX_DXF_IMPORT_BYTES / (1024 * 1024)} MiB import limit`,
    };
  }
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
  if (ext === "dwg") {
    return {
      ok: false,
      error: "DWG is not supported — export ASCII DXF (R12) from CAD first",
    };
  }
  const buf = await file.arrayBuffer();
  if (isBinaryDxf(buf)) {
    return {
      ok: false,
      error: "Binary DXF is not supported — use ASCII DXF",
    };
  }
  const text = new TextDecoder("utf-8", { fatal: false }).decode(buf);
  if (!/^\s*0\s*[\r\n]+SECTION/im.test(text) && !/\bENTITIES\b/i.test(text)) {
    return {
      ok: false,
      error: "File does not look like ASCII DXF (missing SECTION/ENTITIES)",
    };
  }
  const parsed = parseDxfAscii(text);
  const usable =
    parsed.segments.length +
    parsed.polylines.reduce((n, p) => n + Math.max(0, p.points.length - 1), 0);
  if (usable === 0) {
    return {
      ok: false,
      error:
        parsed.warnings[0] ??
        "No importable LINE / LWPOLYLINE / POLYLINE geometry found",
    };
  }
  return { ok: true, parsed, fileName: file.name };
}

export function dxfAcceptAttr(): string {
  return ".dxf,application/dxf,image/vnd.dxf,text/plain";
}
