/**
 * Install dim / leader style templates (Wave 13 · W13-C).
 * Named presets: arrow style, text size, offset — apply to fitting-plan lite.
 * Honesty: local dim chrome — not MSA drawing standards server.
 */

export const INSTALL_DIM_STYLE_HONESTY =
  "Local install dim / leader chrome — not MSA drawing standards or Flex Cloud sheet styles.";

export const INSTALL_DIM_STYLE_STORAGE_KEY =
  "studiocad.install-dim-styles.v1";

/** Terminator / arrow chrome at leader ends. */
export type InstallDimArrowStyle =
  | "none"
  | "filled"
  | "open"
  | "tick"
  | "dot";

export const INSTALL_DIM_ARROW_STYLES: readonly InstallDimArrowStyle[] = [
  "none",
  "filled",
  "open",
  "tick",
  "dot",
] as const;

/** Visual style applied to install leaders + fitting-plan dim annotations. */
export type InstallDimStyle = {
  /** Stroke for leader / dim lines. */
  stroke: string;
  /** Label fill colour. */
  labelFill: string;
  /** Line width in SVG user units (plan overlays use non-scaling stroke). */
  strokeWidth: number;
  /** CSS stroke-dasharray; empty / null = solid. */
  dashArray: string | null;
  /**
   * Text size multiplier vs default plan label (1 = standard).
   * Prefer this over legacy `labelScale`.
   */
  textSize: number;
  /** Arrow / terminator style at dim ends. */
  arrowStyle: InstallDimArrowStyle;
  /** Arrow / tick / dot size in mm (world). */
  arrowMm: number;
  /** Perpendicular offset of dim chord from source→target (mm) on regenerate. */
  offsetMm: number;
  /** Soft halo behind label for readability. */
  labelHalo: boolean;
};

export type InstallDimStylePreset = {
  id: string;
  name: string;
  description: string;
  style: InstallDimStyle;
  /** Built-in demo rows. */
  builtin: boolean;
};

export type BuiltinInstallDimStyleId =
  | "standard"
  | "bold"
  | "compact"
  | "dashed-amber"
  | "install-blue"
  | "print-heavy";

export const BUILTIN_INSTALL_DIM_STYLE_IDS: readonly BuiltinInstallDimStyleId[] =
  [
    "standard",
    "bold",
    "compact",
    "dashed-amber",
    "install-blue",
    "print-heavy",
  ] as const;

const DEFAULT_STYLE: InstallDimStyle = {
  stroke: "#64748b",
  labelFill: "#334155",
  strokeWidth: 1.25,
  dashArray: null,
  textSize: 1,
  arrowStyle: "none",
  arrowMm: 80,
  offsetMm: 0,
  labelHalo: false,
};

export const BUILTIN_INSTALL_DIM_STYLES: readonly InstallDimStylePreset[] = [
  {
    id: "standard",
    name: "Standard",
    description: "Slate solid leaders — default CadShell chrome",
    style: { ...DEFAULT_STYLE },
    builtin: true,
  },
  {
    id: "bold",
    name: "Bold",
    description: "Heavier stroke + larger text + filled arrows + offset",
    style: {
      stroke: "#1e293b",
      labelFill: "#0f172a",
      strokeWidth: 2.25,
      dashArray: null,
      textSize: 1.25,
      arrowStyle: "filled",
      arrowMm: 110,
      offsetMm: 60,
      labelHalo: true,
    },
    builtin: true,
  },
  {
    id: "compact",
    name: "Compact",
    description: "Thin lines + smaller text + tick marks",
    style: {
      stroke: "#94a3b8",
      labelFill: "#475569",
      strokeWidth: 0.9,
      dashArray: null,
      textSize: 0.8,
      arrowStyle: "tick",
      arrowMm: 50,
      offsetMm: 40,
      labelHalo: false,
    },
    builtin: true,
  },
  {
    id: "dashed-amber",
    name: "Dashed amber",
    description: "Amber dashed leaders (ref-point look)",
    style: {
      stroke: "#d97706",
      labelFill: "#92400e",
      strokeWidth: 1.35,
      dashArray: "8 6",
      textSize: 1,
      arrowStyle: "dot",
      arrowMm: 40,
      offsetMm: 0,
      labelHalo: false,
    },
    builtin: true,
  },
  {
    id: "install-blue",
    name: "Install blue",
    description: "Electrical / install accent with open arrows",
    style: {
      stroke: "#1e5aab",
      labelFill: "#1e3a5f",
      strokeWidth: 1.5,
      dashArray: null,
      textSize: 1.05,
      arrowStyle: "open",
      arrowMm: 95,
      offsetMm: 50,
      labelHalo: true,
    },
    builtin: true,
  },
  {
    id: "print-heavy",
    name: "Print heavy",
    description: "High-contrast solid for browser print sheets",
    style: {
      stroke: "#111827",
      labelFill: "#111827",
      strokeWidth: 2.5,
      dashArray: null,
      textSize: 1.3,
      arrowStyle: "filled",
      arrowMm: 120,
      offsetMm: 80,
      labelHalo: true,
    },
    builtin: true,
  },
] as const;

export const INSTALL_DIM_STYLE_LABELS: Record<BuiltinInstallDimStyleId, string> =
  {
    standard: "Standard",
    bold: "Bold",
    compact: "Compact",
    "dashed-amber": "Dashed amber",
    "install-blue": "Install blue",
    "print-heavy": "Print heavy",
  };

type StoredInstallDimStyles = {
  lastStyleId: string | null;
  customPresets: InstallDimStylePreset[];
};

function emptyStored(): StoredInstallDimStyles {
  return { lastStyleId: null, customPresets: [] };
}

function clampNum(n: unknown, min: number, max: number, fallback: number): number {
  if (typeof n !== "number" || !Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

function isArrowStyle(v: unknown): v is InstallDimArrowStyle {
  return (
    typeof v === "string" &&
    (INSTALL_DIM_ARROW_STYLES as readonly string[]).includes(v)
  );
}

export function normalizeInstallDimStyle(
  raw: unknown,
  fallback: InstallDimStyle = DEFAULT_STYLE,
): InstallDimStyle {
  if (!raw || typeof raw !== "object") return { ...fallback };
  const r = raw as Record<string, unknown>;
  const stroke =
    typeof r.stroke === "string" && r.stroke.trim()
      ? r.stroke.trim()
      : fallback.stroke;
  const labelFill =
    typeof r.labelFill === "string" && r.labelFill.trim()
      ? r.labelFill.trim()
      : fallback.labelFill;
  const dashRaw = r.dashArray;
  const dashArray =
    dashRaw === null || dashRaw === undefined || dashRaw === ""
      ? null
      : typeof dashRaw === "string"
        ? dashRaw.trim() || null
        : fallback.dashArray;

  // Prefer textSize; accept legacy labelScale.
  const textSize = clampNum(
    r.textSize ?? r.labelScale,
    0.5,
    2.5,
    fallback.textSize,
  );

  let arrowStyle: InstallDimArrowStyle = fallback.arrowStyle;
  if (isArrowStyle(r.arrowStyle)) {
    arrowStyle = r.arrowStyle;
  } else if (typeof r.showArrowheads === "boolean") {
    arrowStyle = r.showArrowheads ? "filled" : "none";
  }

  return {
    stroke,
    labelFill,
    strokeWidth: clampNum(r.strokeWidth, 0.4, 6, fallback.strokeWidth),
    dashArray,
    textSize,
    arrowStyle,
    arrowMm: clampNum(r.arrowMm, 20, 400, fallback.arrowMm),
    offsetMm: clampNum(r.offsetMm, -500, 500, fallback.offsetMm),
    labelHalo:
      typeof r.labelHalo === "boolean" ? r.labelHalo : fallback.labelHalo,
  };
}

export function normalizeInstallDimStylePreset(
  raw: unknown,
): InstallDimStylePreset | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.id !== "string" || !r.id.trim()) return null;
  if (typeof r.name !== "string" || !r.name.trim()) return null;
  return {
    id: r.id.trim(),
    name: r.name.trim(),
    description:
      typeof r.description === "string" ? r.description.trim() : "",
    style: normalizeInstallDimStyle(r.style),
    builtin: false,
  };
}

function normalizeStored(raw: unknown): StoredInstallDimStyles {
  if (!raw || typeof raw !== "object") return emptyStored();
  const rec = raw as Record<string, unknown>;
  const lastStyleId =
    typeof rec.lastStyleId === "string" || rec.lastStyleId === null
      ? (rec.lastStyleId as string | null)
      : null;
  const customPresets: InstallDimStylePreset[] = [];
  if (Array.isArray(rec.customPresets)) {
    for (const item of rec.customPresets) {
      const p = normalizeInstallDimStylePreset(item);
      if (p) customPresets.push(p);
    }
  }
  return { lastStyleId, customPresets };
}

export function loadStoredInstallDimStyles(): StoredInstallDimStyles {
  if (typeof localStorage === "undefined") return emptyStored();
  try {
    const raw = localStorage.getItem(INSTALL_DIM_STYLE_STORAGE_KEY);
    if (!raw) return emptyStored();
    return normalizeStored(JSON.parse(raw));
  } catch {
    return emptyStored();
  }
}

export function saveStoredInstallDimStyles(data: StoredInstallDimStyles): void {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.setItem(INSTALL_DIM_STYLE_STORAGE_KEY, JSON.stringify(data));
  } catch {
    /* ignore quota */
  }
}

export function persistLastInstallDimStyleId(id: string | null): void {
  const cur = loadStoredInstallDimStyles();
  saveStoredInstallDimStyles({ ...cur, lastStyleId: id });
}

export function isBuiltinInstallDimStyleId(
  id: string,
): id is BuiltinInstallDimStyleId {
  return (BUILTIN_INSTALL_DIM_STYLE_IDS as readonly string[]).includes(id);
}

export function getBuiltinInstallDimStyle(
  id: string,
): InstallDimStylePreset | undefined {
  return BUILTIN_INSTALL_DIM_STYLES.find((p) => p.id === id);
}

/** Built-ins first, then localStorage customs, then optional scene-embedded. */
export function listInstallDimStyles(
  sceneEmbedded?: readonly InstallDimStylePreset[] | null,
): InstallDimStylePreset[] {
  const stored = loadStoredInstallDimStyles();
  const byId = new Map<string, InstallDimStylePreset>();
  for (const p of BUILTIN_INSTALL_DIM_STYLES) {
    byId.set(p.id, { ...p, style: { ...p.style } });
  }
  for (const p of stored.customPresets) {
    byId.set(p.id, { ...p, style: { ...p.style }, builtin: false });
  }
  if (sceneEmbedded) {
    for (const raw of sceneEmbedded) {
      const p = normalizeInstallDimStylePreset(raw);
      if (!p || isBuiltinInstallDimStyleId(p.id)) continue;
      byId.set(p.id, p);
    }
  }
  return [...byId.values()];
}

export function resolveInstallDimStylePreset(
  id: string | null | undefined,
  sceneEmbedded?: readonly InstallDimStylePreset[] | null,
): InstallDimStylePreset {
  const fallback = BUILTIN_INSTALL_DIM_STYLES[0]!;
  if (!id) return { ...fallback, style: { ...fallback.style } };
  const builtin = getBuiltinInstallDimStyle(id);
  if (builtin) return { ...builtin, style: { ...builtin.style } };
  const listed = listInstallDimStyles(sceneEmbedded).find((p) => p.id === id);
  if (listed) return { ...listed, style: { ...listed.style } };
  return { ...fallback, style: { ...fallback.style } };
}

export function resolveActiveInstallDimStyle(
  activeId: string | null | undefined,
  sceneEmbedded?: readonly InstallDimStylePreset[] | null,
): InstallDimStyle {
  return resolveInstallDimStylePreset(activeId, sceneEmbedded).style;
}

/** Save / update a custom preset in localStorage. */
export function saveCustomInstallDimStyle(
  name: string,
  style: InstallDimStyle,
  id?: string,
): InstallDimStylePreset {
  const stored = loadStoredInstallDimStyles();
  const preset: InstallDimStylePreset = {
    id: id ?? `ids-${Date.now().toString(36)}`,
    name: name.trim() || "Custom dim style",
    description: "User-saved install dim / leader style",
    style: normalizeInstallDimStyle(style),
    builtin: false,
  };
  const next = stored.customPresets.filter((p) => p.id !== preset.id);
  next.push(preset);
  saveStoredInstallDimStyles({
    lastStyleId: preset.id,
    customPresets: next,
  });
  return preset;
}

export function deleteCustomInstallDimStyle(id: string): boolean {
  if (isBuiltinInstallDimStyleId(id)) return false;
  const stored = loadStoredInstallDimStyles();
  const next = stored.customPresets.filter((p) => p.id !== id);
  if (next.length === stored.customPresets.length) return false;
  saveStoredInstallDimStyles({
    lastStyleId: stored.lastStyleId === id ? "standard" : stored.lastStyleId,
    customPresets: next,
  });
  return true;
}

/**
 * Offset a dim chord perpendicular to (x1,y1)→(x2,y2) by `offsetMm`.
 * Positive = left of direction of travel (screen y-down SVG).
 */
export function offsetInstallDimChord(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  offsetMm: number,
): { x1: number; y1: number; x2: number; y2: number } {
  if (!offsetMm) {
    return {
      x1: Math.round(x1),
      y1: Math.round(y1),
      x2: Math.round(x2),
      y2: Math.round(y2),
    };
  }
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  if (len < 1e-3) {
    return {
      x1: Math.round(x1),
      y1: Math.round(y1),
      x2: Math.round(x2),
      y2: Math.round(y2),
    };
  }
  // Perpendicular (left of travel in y-down): (-dy, dx) / len
  const nx = -dy / len;
  const ny = dx / len;
  const ox = nx * offsetMm;
  const oy = ny * offsetMm;
  return {
    x1: Math.round(x1 + ox),
    y1: Math.round(y1 + oy),
    x2: Math.round(x2 + ox),
    y2: Math.round(y2 + oy),
  };
}

/** Apply active style offset to a raw dim annotation geometry. */
export function applyInstallDimStyleOffset(
  dim: {
    x1: number;
    y1: number;
    x2: number;
    y2: number;
  },
  style: InstallDimStyle,
): { x1: number; y1: number; x2: number; y2: number } {
  return offsetInstallDimChord(dim.x1, dim.y1, dim.x2, dim.y2, style.offsetMm);
}

/** Filled / open arrowhead polygon points (world mm) toward (toX,toY). */
export function installDimArrowPoints(
  fromX: number,
  fromY: number,
  toX: number,
  toY: number,
  arrowMm: number,
): string | null {
  const dx = toX - fromX;
  const dy = toY - fromY;
  const len = Math.hypot(dx, dy);
  if (len < 1e-3) return null;
  const ux = dx / len;
  const uy = dy / len;
  const size = Math.max(20, arrowMm);
  const tipX = toX;
  const tipY = toY;
  const baseX = toX - ux * size;
  const baseY = toY - uy * size;
  const px = -uy;
  const py = ux;
  const half = size * 0.35;
  const a1x = baseX + px * half;
  const a1y = baseY + py * half;
  const a2x = baseX - px * half;
  const a2y = baseY - py * half;
  return `${tipX},${tipY} ${a1x},${a1y} ${a2x},${a2y}`;
}

/** Tick mark endpoints perpendicular at (atX,atY) along chord direction. */
export function installDimTickSegment(
  fromX: number,
  fromY: number,
  toX: number,
  toY: number,
  atX: number,
  atY: number,
  tickMm: number,
): { x1: number; y1: number; x2: number; y2: number } | null {
  const dx = toX - fromX;
  const dy = toY - fromY;
  const len = Math.hypot(dx, dy);
  if (len < 1e-3) return null;
  const nx = -dy / len;
  const ny = dx / len;
  const half = Math.max(12, tickMm * 0.5);
  return {
    x1: atX + nx * half,
    y1: atY + ny * half,
    x2: atX - nx * half,
    y2: atY - ny * half,
  };
}

/** Inline SVG attributes for a dim/leader line (plan + print). */
export function installDimLineSvgAttrs(style: InstallDimStyle): {
  stroke: string;
  strokeWidth: number;
  strokeDasharray?: string;
} {
  const attrs: {
    stroke: string;
    strokeWidth: number;
    strokeDasharray?: string;
  } = {
    stroke: style.stroke,
    strokeWidth: style.strokeWidth,
  };
  if (style.dashArray) attrs.strokeDasharray = style.dashArray;
  return attrs;
}

/** HTML attribute string for print SVG lines. */
export function installDimLineHtmlAttrs(style: InstallDimStyle): string {
  const dash = style.dashArray
    ? ` stroke-dasharray="${style.dashArray}"`
    : "";
  return `stroke="${style.stroke}" stroke-width="${style.strokeWidth}"${dash}`;
}

/** SVG markup for end terminators (print / export). */
export function installDimTerminatorsHtml(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  style: InstallDimStyle,
): string {
  if (style.arrowStyle === "none") return "";
  const parts: string[] = [];
  const stroke = style.stroke;
  const sw = style.strokeWidth;
  if (style.arrowStyle === "filled" || style.arrowStyle === "open") {
    for (const [fx, fy, tx, ty] of [
      [x2, y2, x1, y1],
      [x1, y1, x2, y2],
    ] as const) {
      const pts = installDimArrowPoints(fx, fy, tx, ty, style.arrowMm);
      if (!pts) continue;
      if (style.arrowStyle === "filled") {
        parts.push(
          `<polygon points="${pts}" fill="${stroke}" stroke="none"/>`,
        );
      } else {
        parts.push(
          `<polyline points="${pts}" fill="none" stroke="${stroke}" stroke-width="${sw}" stroke-linejoin="round"/>`,
        );
      }
    }
  } else if (style.arrowStyle === "tick") {
    for (const [ax, ay] of [
      [x1, y1],
      [x2, y2],
    ] as const) {
      const tick = installDimTickSegment(x1, y1, x2, y2, ax, ay, style.arrowMm);
      if (!tick) continue;
      parts.push(
        `<line x1="${tick.x1}" y1="${tick.y1}" x2="${tick.x2}" y2="${tick.y2}" stroke="${stroke}" stroke-width="${sw}"/>`,
      );
    }
  } else if (style.arrowStyle === "dot") {
    const r = Math.max(8, style.arrowMm * 0.22);
    parts.push(
      `<circle cx="${x1}" cy="${y1}" r="${r}" fill="${stroke}"/>`,
      `<circle cx="${x2}" cy="${y2}" r="${r}" fill="${stroke}"/>`,
    );
  }
  return parts.join("\n");
}

/** Default active id when scene omits the field. */
export function defaultInstallDimStyleId(): BuiltinInstallDimStyleId {
  const stored = loadStoredInstallDimStyles().lastStyleId;
  if (stored && listInstallDimStyles().some((p) => p.id === stored)) {
    return isBuiltinInstallDimStyleId(stored) ? stored : "standard";
  }
  return "standard";
}

export function createDefaultInstallDimStyle(): InstallDimStyle {
  return { ...DEFAULT_STYLE };
}
