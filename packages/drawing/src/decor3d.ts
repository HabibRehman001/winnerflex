/**
 * Decor3D model stubs — materials / grips / stream I/O.
 * Spec: docs/specs/decor3d.md (behaviour only; original TS).
 * Material library finish codes: see decor.ts MATERIAL_LIBRARY (§5 finishes).
 */

import type { DocumentRef } from "./document.js";

/** Kind byte observed for numeric décor params. */
export const DECOR_PARAM_KIND_NUMERIC = 0x05;

/** Equation write gates on flags. */
export const DECOR_FLAG_EQUATION_A = 0x20;
export const DECOR_FLAG_EQUATION_B = 0x40;

/**
 * Invented domain names for paired Parameter + ColorRef slots.
 * Slot count / pairing / stream order preserved; names are StudioCAD originals.
 */
export const DECOR_SLOT_NAMES = [
  "thickness",
  "offsetX",
  "offsetY",
  "offsetZ",
  "overhangFront",
  "overhangBack",
  "edgeRadius",
  "reveal",
  "plinthHeight",
  "corniceHeight",
  "fillerWidth",
  "grainAngle",
] as const;

export type DecorSlotName = (typeof DECOR_SLOT_NAMES)[number];

export interface Stream {
  writeInt(v: number): void;
  writeDouble(v: number): void;
  writeString(v: string): void;
  readInt(): number;
  readDouble(): number;
  readString(): string;
  writeStreamable(obj: Streamable | null): void;
  readStreamable<T extends Streamable>(factory: () => T): T | null;
}

export interface Streamable {
  read(stream: Stream, version: number): number;
  write(stream: Stream, version: number): number;
}

export interface LibEntryRef {
  a: number;
  b: number;
}

export interface Parameter {
  value: number;
  kind: number;
  libEntry?: LibEntryRef;
  /** StudioCAD domain label (not recovered from vendor Write body). */
  name?: string;
}

export interface ColorRef {
  id: string;
}

export interface ColorRefArray {
  items: ColorRef[];
  /** Capacity hint used by empty sentinel pairs (observed hint 3). */
  capacityHint?: number;
}

export interface GripPlacement {
  getPosition(): { x: number; y: number; z: number };
  setPosition(x: number, y: number, z: number): void;
  /** Euler rotation degrees (StudioCAD placement; accompanies XYZ). */
  getRotation(): { x: number; y: number; z: number };
  setRotation(x: number, y: number, z: number): void;
  /** Per-axis scale factors (default 1). */
  getScale(): { x: number; y: number; z: number };
  setScale(x: number, y: number, z: number): void;
  serialize(stream: Stream): void;
  deserialize(stream: Stream): void;
}

export interface Equation {
  getEquation(): string;
  setEquation(value: string): void;
}

export interface Decor3DPart {
  id: string;
}

export interface DecorParamSlot {
  name: DecorSlotName;
  parameter: Parameter | null;
  colors: ColorRefArray | null;
}

export interface Decor3D extends Streamable {
  id: number;
  /** Display label (StudioCAD; not a recovered vendor string table). */
  name: string;
  /** Viewport visibility (StudioCAD; default true). */
  visible: boolean;
  /** When true, transform/name edits and delete/move are blocked. */
  locked: boolean;
  /** Freeform stub notes (StudioCAD). */
  notes: string;
  /**
   * Catalog article code linkage (prodacc Article / drawing supplier décor path).
   * StudioCAD domain field; not a recovered Write string literal.
   */
  articleCode: string;
  /**
   * Primary finish / material code (catalog finishCodes[0] / placeholder materialHint).
   */
  finish: string;
  /**
   * Supplier label / id (catalog supplierId; drawing GetFrontDecor supplier décor array).
   */
  supplier: string;
  /**
   * Product family / category (catalog category; e.g. Base, Wall, Sink).
   */
  category: string;
  /**
   * Catalog list/unit price snapshot (null = unset; prefer over name-parse pricing).
   */
  listPrice: number | null;
  /**
   * Quote quantity (default 1). Line total = listPrice × quantity when priced.
   */
  quantity: number;
  /**
   * Optional project room assignment (SceneObject id with kind "room"; null = unassigned).
   */
  roomId: string | null;
  flags: number;
  grip: GripPlacement;
  geometry: [number, number, number, number, number, number];
  params: DecorParamSlot[];
  equations?: { a?: Equation; b?: Equation };
  doubleArray?: number[];
  parts?: Decor3DPart[];
  elementHandles?: unknown;
  setDefaultValues(): void;
}

export function defaultDecorName(id: number): string {
  return `Decor ${id}`;
}

export interface Decor3DRepository {
  getById(id: number): Decor3D | null;
  getFrontDecor(doc: DocumentRef, id: number): Decor3D | null;
}

export interface DecorProfile {
  id: string;
  parDef?: unknown;
  paramMaps?: unknown;
}

export interface Decor3DProfileManager {
  createProfile(): Promise<DecorProfile>;
}

export interface DecorArray {
  getDecor(index: number): Decor3D | null;
}

// —— Memory stream ——

type Token =
  | { t: "i"; v: number }
  | { t: "d"; v: number }
  | { t: "s"; v: string }
  | { t: "null" }
  | { t: "obj"; v: Token[] };

export function createMemoryStream(initial?: Token[]): Stream & {
  tokens: Token[];
  rewind(): void;
} {
  const tokens: Token[] = initial ? [...initial] : [];
  let cursor = 0;

  return {
    tokens,
    rewind() {
      cursor = 0;
    },
    writeInt(v) {
      tokens.push({ t: "i", v: v | 0 });
    },
    writeDouble(v) {
      tokens.push({ t: "d", v });
    },
    writeString(v) {
      tokens.push({ t: "s", v });
    },
    readInt() {
      const tok = tokens[cursor++];
      if (!tok || tok.t !== "i") throw new Error("stream: expected int");
      return tok.v;
    },
    readDouble() {
      const tok = tokens[cursor++];
      if (!tok || tok.t !== "d") throw new Error("stream: expected double");
      return tok.v;
    },
    readString() {
      const tok = tokens[cursor++];
      if (!tok || tok.t !== "s") throw new Error("stream: expected string");
      return tok.v;
    },
    writeStreamable(obj) {
      if (!obj) {
        tokens.push({ t: "null" });
        return;
      }
      const nested = createMemoryStream();
      obj.write(nested, 1);
      tokens.push({ t: "obj", v: nested.tokens });
    },
    readStreamable<T extends Streamable>(factory: () => T): T | null {
      const tok = tokens[cursor++];
      if (!tok || tok.t === "null") return null;
      if (tok.t !== "obj") throw new Error("stream: expected streamable");
      const nested = createMemoryStream(tok.v);
      const obj = factory();
      obj.read(nested, 1);
      return obj;
    },
  };
}

function createGrip(): GripPlacement {
  let x = 0;
  let y = 0;
  let z = 0;
  let rotX = 0;
  let rotY = 0;
  let rotZ = 0;
  let scaleX = 1;
  let scaleY = 1;
  let scaleZ = 1;
  return {
    getPosition() {
      return { x, y, z };
    },
    setPosition(nx, ny, nz) {
      x = nx;
      y = ny;
      z = nz;
    },
    getRotation() {
      return { x: rotX, y: rotY, z: rotZ };
    },
    setRotation(nx, ny, nz) {
      rotX = nx;
      rotY = ny;
      rotZ = nz;
    },
    getScale() {
      return { x: scaleX, y: scaleY, z: scaleZ };
    },
    setScale(nx, ny, nz) {
      scaleX = nx;
      scaleY = ny;
      scaleZ = nz;
    },
    serialize(stream) {
      stream.writeDouble(x);
      stream.writeDouble(y);
      stream.writeDouble(z);
      stream.writeDouble(rotX);
      stream.writeDouble(rotY);
      stream.writeDouble(rotZ);
      stream.writeDouble(scaleX);
      stream.writeDouble(scaleY);
      stream.writeDouble(scaleZ);
    },
    deserialize(stream) {
      x = stream.readDouble();
      y = stream.readDouble();
      z = stream.readDouble();
      rotX = stream.readDouble();
      rotY = stream.readDouble();
      rotZ = stream.readDouble();
      scaleX = stream.readDouble();
      scaleY = stream.readDouble();
      scaleZ = stream.readDouble();
    },
  };
}

function createEquation(initial = ""): Equation {
  let text = initial;
  return {
    getEquation: () => text,
    setEquation: (v) => {
      text = v;
    },
  };
}

function emptyParam(name: string, value = 0): Parameter {
  return {
    value,
    kind: DECOR_PARAM_KIND_NUMERIC,
    libEntry: { a: -1, b: 0 },
    name,
  };
}

function emptyColors(capacityHint = 0): ColorRefArray {
  return { items: [], capacityHint };
}

function writeParameter(stream: Stream, p: Parameter): void {
  stream.writeDouble(p.value);
  stream.writeInt(p.kind);
  stream.writeInt(p.libEntry?.a ?? -1);
  stream.writeInt(p.libEntry?.b ?? 0);
  stream.writeString(p.name ?? "");
}

function readParameter(stream: Stream): Parameter {
  return {
    value: stream.readDouble(),
    kind: stream.readInt(),
    libEntry: { a: stream.readInt(), b: stream.readInt() },
    name: stream.readString(),
  };
}

function writeColors(stream: Stream, c: ColorRefArray): void {
  stream.writeInt(c.capacityHint ?? c.items.length);
  stream.writeInt(c.items.length);
  for (const item of c.items) stream.writeString(item.id);
}

function readColors(stream: Stream): ColorRefArray {
  const capacityHint = stream.readInt();
  const n = stream.readInt();
  const items: ColorRef[] = [];
  for (let i = 0; i < n; i++) items.push({ id: stream.readString() });
  return { items, capacityHint };
}

/** Wrap Parameter as Streamable for writeStreamable / readStreamable. */
function parameterStreamable(seed?: Parameter): Streamable & {
  value: Parameter | null;
} {
  const box: { value: Parameter | null } = { value: seed ?? null };
  return {
    get value() {
      return box.value;
    },
    set value(v) {
      box.value = v;
    },
    write(stream) {
      if (!box.value) return 1;
      writeParameter(stream, box.value);
      return 0;
    },
    read(stream) {
      box.value = readParameter(stream);
      return 0;
    },
  };
}

function colorsStreamable(seed?: ColorRefArray): Streamable & {
  value: ColorRefArray | null;
} {
  const box: { value: ColorRefArray | null } = { value: seed ?? null };
  return {
    get value() {
      return box.value;
    },
    set value(v) {
      box.value = v;
    },
    write(stream) {
      if (!box.value) return 1;
      writeColors(stream, box.value);
      return 0;
    },
    read(stream) {
      box.value = readColors(stream);
      return 0;
    },
  };
}

export function createDecor3D(id: number): Decor3D {
  const grip = createGrip();
  const geometry: [number, number, number, number, number, number] = [
    -1, -1, -1, -1, -1, -1,
  ];
  const params: DecorParamSlot[] = DECOR_SLOT_NAMES.map((name) => ({
    name,
    parameter: null,
    colors: null,
  }));

  const decor: Decor3D = {
    id,
    name: defaultDecorName(id),
    visible: true,
    locked: false,
    notes: "",
    articleCode: "",
    finish: "",
    supplier: "",
    category: "",
    listPrice: null,
    quantity: 1,
    roomId: null,
    flags: 0,
    grip,
    geometry,
    params,
    equations: undefined,
    doubleArray: undefined,
    parts: undefined,
    elementHandles: undefined,

    setDefaultValues() {
      // Allocate Parameter/ColorRef graphs; geometry [-1…] sentinels stay.
      decor.name = defaultDecorName(decor.id);
      decor.visible = true;
      decor.locked = false;
      decor.notes = "";
      decor.articleCode = "";
      decor.finish = "";
      decor.supplier = "";
      decor.category = "";
      decor.listPrice = null;
      decor.quantity = 1;
      decor.roomId = null;
      decor.grip.setPosition(0, 0, 0);
      decor.grip.setRotation(0, 0, 0);
      decor.grip.setScale(1, 1, 1);
      for (const slot of decor.params) {
        slot.parameter = emptyParam(slot.name, 0);
        slot.colors = emptyColors();
      }
      decor.doubleArray = [];
      decor.parts = [];
      decor.equations = {
        a: createEquation(),
        b: createEquation(),
      };
      decor.elementHandles = [];
    },

    write(stream, _version) {
      stream.writeInt(decor.id);
      stream.writeInt(0);
      stream.writeString(decor.name);
      stream.writeInt(decor.visible ? 1 : 0);
      stream.writeInt(decor.locked ? 1 : 0);
      stream.writeString(decor.notes ?? "");
      stream.writeString(decor.articleCode ?? "");
      stream.writeString(decor.finish ?? "");
      stream.writeString(decor.supplier ?? "");
      stream.writeString(decor.category ?? "");
      if (
        decor.listPrice != null &&
        typeof decor.listPrice === "number" &&
        Number.isFinite(decor.listPrice)
      ) {
        stream.writeInt(1);
        stream.writeDouble(decor.listPrice);
      } else {
        stream.writeInt(0);
      }
      stream.writeDouble(
        typeof decor.quantity === "number" &&
          Number.isFinite(decor.quantity) &&
          decor.quantity > 0
          ? decor.quantity
          : 1,
      );
      stream.writeString(decor.roomId ?? "");
      decor.grip.serialize(stream);
      for (const g of decor.geometry) stream.writeDouble(g);

      for (const slot of decor.params) {
        stream.writeStreamable(
          slot.parameter ? parameterStreamable(slot.parameter) : null,
        );
        stream.writeStreamable(
          slot.colors ? colorsStreamable(slot.colors) : null,
        );
      }

      stream.writeInt(decor.flags);

      // Sentinel empty Parameter + ColorRefArray (capacity hint 3)
      stream.writeStreamable(parameterStreamable(emptyParam("_sentinel", 0)));
      stream.writeStreamable(colorsStreamable(emptyColors(3)));

      const doubles = decor.doubleArray ?? [];
      stream.writeInt(doubles.length);
      for (const d of doubles) stream.writeDouble(d);

      if (decor.flags & DECOR_FLAG_EQUATION_A) {
        stream.writeString(decor.equations?.a?.getEquation() ?? "");
      }
      if (decor.flags & DECOR_FLAG_EQUATION_B) {
        stream.writeString(decor.equations?.b?.getEquation() ?? "");
      }

      const parts = decor.parts ?? [];
      stream.writeInt(parts.length);
      for (const p of parts) stream.writeString(p.id);

      return 0;
    },

    read(stream, _version) {
      decor.id = stream.readInt();
      stream.readInt();
      decor.name = stream.readString() || defaultDecorName(decor.id);
      decor.visible = stream.readInt() !== 0;
      decor.locked = stream.readInt() !== 0;
      decor.notes = stream.readString();
      decor.articleCode = stream.readString();
      decor.finish = stream.readString();
      decor.supplier = stream.readString();
      decor.category = stream.readString();
      if (stream.readInt() !== 0) {
        decor.listPrice = stream.readDouble();
      } else {
        decor.listPrice = null;
      }
      {
        const q = stream.readDouble();
        decor.quantity =
          Number.isFinite(q) && q > 0 ? q : 1;
      }
      {
        const rid = stream.readString();
        decor.roomId = rid ? rid : null;
      }
      decor.grip.deserialize(stream);
      for (let i = 0; i < 6; i++) {
        decor.geometry[i] = stream.readDouble();
      }

      for (const slot of decor.params) {
        const pBox = parameterStreamable();
        const p = stream.readStreamable(() => pBox);
        slot.parameter = p ? pBox.value : null;
        const cBox = colorsStreamable();
        const c = stream.readStreamable(() => cBox);
        slot.colors = c ? cBox.value : null;
      }

      decor.flags = stream.readInt();

      stream.readStreamable(() => parameterStreamable(emptyParam("_sentinel")));
      stream.readStreamable(() => colorsStreamable(emptyColors(3)));

      const n = stream.readInt();
      decor.doubleArray = [];
      for (let i = 0; i < n; i++) decor.doubleArray.push(stream.readDouble());

      decor.equations = {
        a: createEquation(),
        b: createEquation(),
      };
      if (decor.flags & DECOR_FLAG_EQUATION_A) {
        decor.equations.a!.setEquation(stream.readString());
      }
      if (decor.flags & DECOR_FLAG_EQUATION_B) {
        decor.equations.b!.setEquation(stream.readString());
      }

      const pn = stream.readInt();
      decor.parts = [];
      for (let i = 0; i < pn; i++) {
        decor.parts.push({ id: stream.readString() });
      }

      return 0;
    },
  };

  return decor;
}

export function createDecor3DRepository(
  seed?: Iterable<Decor3D>,
): Decor3DRepository {
  const map = new Map<number, Decor3D>();
  if (seed) {
    for (const d of seed) map.set(d.id, d);
  }
  return {
    getById(id) {
      return map.get(id) ?? null;
    },
    getFrontDecor(_doc, id) {
      if (id === -1) return null;
      return map.get(id) ?? null;
    },
  };
}

export function createDecorArray(items: Array<Decor3D | null>): DecorArray {
  return {
    getDecor(index) {
      if (index < 0 || index >= items.length) return null;
      return items[index] ?? null;
    },
  };
}

export function createDecor3DProfileManager(): Decor3DProfileManager {
  return {
    async createProfile() {
      return {
        id: `profile-${Date.now()}`,
        parDef: { chunk: "ParDef", entries: [] },
        paramMaps: { chunk: "ParamMaps", maps: [] },
      };
    },
  };
}

export type DecorSnapshot = Omit<Decor3D, keyof Streamable | "setDefaultValues" | "grip" | "equations"> & {
  position: ReturnType<GripPlacement["getPosition"]>;
  rotation: ReturnType<GripPlacement["getRotation"]>;
  scale: ReturnType<GripPlacement["getScale"]>;
  equations?: { a?: string; b?: string };
};

export function captureDecor(decor: Decor3D): DecorSnapshot {
  const { grip, equations, read: _read, write: _write, setDefaultValues: _defaults, ...state } = decor;
  return structuredClone({
    ...state,
    position: grip.getPosition(),
    rotation: grip.getRotation(),
    scale: grip.getScale(),
    equations: equations && { a: equations.a?.getEquation(), b: equations.b?.getEquation() },
  });
}

function snapshotVector(value: unknown): value is ReturnType<GripPlacement["getPosition"]> {
  return !!value && typeof value === "object" && ["x", "y", "z"].every((axis) =>
    Number.isFinite((value as Record<string, unknown>)[axis]));
}

export function restoreDecor(value: unknown): Decor3D {
  if (!value || typeof value !== "object") throw new Error("Invalid saved décor entry.");
  const snapshot = value as DecorSnapshot;
  if (!Number.isSafeInteger(snapshot.id) || snapshot.id < 1
    || ![snapshot.name, snapshot.notes, snapshot.articleCode, snapshot.finish, snapshot.supplier, snapshot.category].every((value) => typeof value === "string")
    || typeof snapshot.visible !== "boolean" || typeof snapshot.locked !== "boolean"
    || (snapshot.listPrice !== null && (!Number.isFinite(snapshot.listPrice) || snapshot.listPrice < 0))
    || !Number.isFinite(snapshot.quantity) || snapshot.quantity <= 0
    || (snapshot.roomId !== null && typeof snapshot.roomId !== "string")
    || !Number.isSafeInteger(snapshot.flags)
    || !Array.isArray(snapshot.geometry) || snapshot.geometry.length !== 6 || !snapshot.geometry.every(Number.isFinite)
    || !Array.isArray(snapshot.params) || snapshot.params.length !== DECOR_SLOT_NAMES.length
    || !snapshotVector(snapshot.position) || !snapshotVector(snapshot.rotation) || !snapshotVector(snapshot.scale)) {
    throw new Error("Invalid saved décor entry.");
  }
  for (const [index, slot] of snapshot.params.entries()) {
    if (!slot || slot.name !== DECOR_SLOT_NAMES[index]
      || (slot.parameter !== null && (!slot.parameter || !Number.isFinite(slot.parameter.value) || !Number.isInteger(slot.parameter.kind)))
      || (slot.colors !== null && (!slot.colors || !Array.isArray(slot.colors.items)
        || !slot.colors.items.every((item) => !!item && typeof item.id === "string")))) {
      throw new Error("Invalid saved décor parameter.");
    }
  }
  const decor = createDecor3D(snapshot.id);
  const { position, rotation, scale, equations } = snapshot;
  for (const equation of [equations?.a, equations?.b]) {
    if (equation !== undefined && typeof equation !== "string") throw new Error("Invalid saved décor equation.");
  }
  decor.name = snapshot.name;
  decor.notes = snapshot.notes;
  decor.articleCode = snapshot.articleCode;
  decor.finish = snapshot.finish;
  decor.supplier = snapshot.supplier;
  decor.category = snapshot.category;
  decor.visible = snapshot.visible;
  decor.locked = snapshot.locked;
  decor.listPrice = snapshot.listPrice;
  decor.quantity = snapshot.quantity;
  decor.roomId = snapshot.roomId;
  decor.flags = snapshot.flags;
  decor.geometry = snapshot.geometry;
  decor.params = snapshot.params;
  decor.doubleArray = snapshot.doubleArray;
  decor.parts = snapshot.parts;
  decor.elementHandles = snapshot.elementHandles;
  decor.grip.setPosition(position.x, position.y, position.z);
  decor.grip.setRotation(rotation.x, rotation.y, rotation.z);
  decor.grip.setScale(scale.x, scale.y, scale.z);
  if (equations) {
    decor.equations = {
      a: equations.a === undefined ? undefined : createEquation(equations.a),
      b: equations.b === undefined ? undefined : createEquation(equations.b),
    };
  }
  return decor;
}

/**
 * Map a Decor3D.finish string onto a material-library hint when present;
 * otherwise fall back to article code for catalog round-trip.
 */
export function decorFinishMaterialHint(decor: Decor3D): string {
  return decor.finish?.trim() || decor.articleCode?.trim() || "";
}

/** Set Decor3D.finish from a material preset id (CadShell apply path). */
export function setDecorMaterialFinish(decor: Decor3D, materialId: string): void {
  decor.finish = materialId;
}
