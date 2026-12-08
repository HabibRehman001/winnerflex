# Spec: Decor3D (materials / grips / stream I/O)

**Package:** `packages/drawing` (decor submodule)  
**Product:** StudioCAD clean-room  
**Status:** Behavioral contract from RE (drawsupp + drawing ProfileManager)  
**Finish note:** Spec authored **2026-11-25 00:22 PKT**

---

## Purpose

Specify the 3D décor / finish entity that carries parameters, color refs, grip placement, equations, and optional part arrays — with deterministic **defaults**, **Read**, and **Write** against a chunked stream abstraction. Implementation is original TS; vendor class names appear only as RE citations.

---

## Public interfaces (TypeScript)

```ts
export interface Stream {
  writeInt(v: number): void;
  writeDouble(v: number): void;
  writeString(v: string): void;
  readInt(): number;
  readDouble(): number;
  readString(): string;
  /** Streamable object << / >> */
  writeStreamable(obj: Streamable | null): void;
  readStreamable<T extends Streamable>(factory: () => T): T | null;
}

export interface Streamable {
  read(stream: Stream, version: number): number;  // 0 = ok
  write(stream: Stream, version: number): number;
}

export interface Parameter {
  value: number;
  /** Observed ctor kind byte '\x05' for numeric décor params */
  kind: number;
  libEntry?: LibEntryRef;
}

export interface LibEntryRef {
  a: number; // often -1 default
  b: number;
}

export interface ColorRefArray {
  items: ColorRef[];
}

export interface ColorRef {
  id: string;
}

export interface GripPlacement {
  // Opaque placement block embedded in Decor3D (@+0x18 in vendor)
  serialize(stream: Stream): void;
  deserialize(stream: Stream): void;
}

export interface Equation {
  getEquation(): string;
}

export interface Decor3DPart {
  id: string;
}

export interface Decor3D extends Streamable {
  id: number;
  flags: number;           // bit 0x20 / 0x40 gate equation writes
  grip: GripPlacement;
  /** Geometry doubles — ctor seeds -1.0 for six slots */
  geometry: [number, number, number, number, number, number];
  /** Parameter + paired ColorRefArray slots (many paired fields) */
  params: DecorParamSlot[];
  equations?: { a?: Equation; b?: Equation };
  doubleArray?: number[];
  parts?: Decor3DPart[];
  elementHandles?: unknown;

  setDefaultValues(): void;
}

export interface DecorParamSlot {
  parameter: Parameter | null;
  colors: ColorRefArray | null;
}

export interface Decor3DRepository {
  getById(id: number): Decor3D | null;
  /** Doc helper: front décor pointer; id -1 → null */
  getFrontDecor(doc: DocumentRef, id: number): Decor3D | null;
}

export interface Decor3DProfileManager {
  createProfile(/* master / param maps */): Promise<DecorProfile>;
}

export interface DecorProfile {
  id: string;
  /** Stream chunks observed: "ParDef", "ParamMaps" */
  parDef?: unknown;
  paramMaps?: unknown;
}

export interface DecorArray {
  getDecor(index: number): Decor3D | null;
}
```

---

## Data models

### Object layout (behavioral)

| Field group | Behaviour |
| --- | --- |
| Identity | `id` at construction (`long`); flags dword |
| Streamable bases | Implements safe/single streamable contracts |
| Grip | Embedded `GripPlacement` constructed in ctor |
| Geometry doubles (6) | Initialized to **-1.0** in ctor |
| Parameter slots | Many `Parameter*` + adjacent `ColorRefArray*` pairs (offsets conceptually from ~0x6c onward) |
| Equations | Optional; written only when flags bits `0x20` / `0x40` set |
| Arrays | `double` array + optional part / equation / handle arrays |
| Master file | Doc path may lazy-load décor master via settings factory when bit `0x40000` path applies |

### Parameter defaults (`setDefaultValues`)

Observed behaviour:

1. Allocate many `Parameter` objects (size ~0x78).
2. Construct each with numeric kind `0x05`, companion `LibEntryRef`, and either **0.0** or other local double seeds.
3. Store pointers into décor slots (`+0x6c`, `+0x74`, `+0x7c`, … through `+0xc4` class of offsets).
4. Allocate / attach `ColorRefArray`, `Equation` arrays, element-handle arrays, part arrays, double arrays as needed.
5. Does **not** replace the six geometry doubles already set to -1.0 in ctor (those remain sentinel “unset”).

Exact parameter *names* are not recovered as string literals in the Write body (typed `operator<<` only) — StudioCAD should invent clear domain names (thickness, offset, …) while preserving **slot count / pairing / stream order**.

### Read / Write contract

**Write** (order matters — mirror for Read):

1. Write id / secondary int field.
2. Write grip doubles / placement block.
3. Write geometry-related doubles.
4. Stream paired `Parameter` + `ColorRefArray` for each décor slot (several groups).
5. Conditionally stream nested streamable at part/equation offsets (null-safe).
6. Write flags-related int; more param/color pairs.
7. Write additional doubles.
8. More param/color pairs.
9. Emit placeholder empty `Parameter` + empty `ColorRefArray` (capacity hint 3) as padding/sentinel pair.
10. Write double-array + optional streamable.
11. Remaining param/color pairs + doubles.
12. If `flags & 0x20` → write equation string A; if `flags & 0x40` → equation string B.
13. Optional further equation-array / part writes (tail of Write).

**Read:** Inverse of Write via `operator>>`-style streamables; version `long` passed through.

**Array accessor:** `DecorArray.getDecor(i)` returns décor at index or null.

---

## Sequence notes

```
ctor(id):
  install streamable vtables
  id = id; flags = 0
  grip = new GripPlacement()
  geometry[0..5] = -1.0
  null all param/color/part pointers

setDefaultValues():
  allocate Parameter/ColorRef/array graph with kind=0x05 numerics
  wire into slots

write(stream, ver):
  serialize fields in fixed order (see above)
  gate equations on flags

read(stream, ver):
  deserialize same order; reconstruct Parameter/ColorRef graphs

doc.getFrontDecor(id):
  if id == -1 → null
  else resolve supplier décor array or load Decor3DMasterFile via settings factory
```

Profile creation (`CreateProfile`) may open stream chunks `"ParDef"` / `"ParamMaps"` — treat as profile definition I/O separate from instance Read/Write.

---

## RE evidence links

| Artifact | Role |
| --- | --- |
| `iso_re_artifacts/BINARY_RE_DRAWING.md` §8 | Decor3D ownership (drawsupp vs drawing) |
| `…/ghidra_out/drawsupp_TPhDecor3D_ctor_J_0x10168bc0.c` | Ctor / -1.0 geometry |
| `…/ghidra_out/drawsupp_TPhDecor3D_SetDefaultValues_0x10166330.c` | Defaults |
| `…/ghidra_out/drawsupp_TPhDecor3D_Read_0x10164ed0.c` | Read |
| `…/ghidra_out/drawsupp_TPhDecor3D_Write_0x10164700.c` | Write order / equation flags |
| `…/ghidra_out/drawsupp_TPhDecor3D_ctor_copy_0x10167bb0.c` | Copy ctor |
| `…/ghidra_out/drawsupp_TPhDecor3D_dtor_0x10165ea0.c` | Dtor |
| `…/ghidra_out/drawsupp_TPhDecor3DISArray_GetDecor_0x101641b0.c` | Array get |
| `…/ghidra_out/drawing_TPhDocDataMgr_GetFrontDecor3DPtr_0x1062ec70.c` | Doc front décor |
| `…/ghidra_out/drawing_TPhDecor3DProfileManager_{ctor,CreateProfile}_*.c` | Profiles |
| Citations | Write `0x10164700`; Read `0x10164ed0`; SetDefaultValues `0x10166330`; ctor `0x10168bc0` |

---

## Open unknowns

1. Human-readable names for each Parameter slot (no string table in Write body).
2. Full meaning of flags beyond `0x20` / `0x40` equation gates and doc `0x40000` lazy-load path.
3. Exact stream version negotiation (`long` version arg) and forward-compat rules.
4. Decor3DMasterFile on-disk format (lazy-load path only referenced).
5. CreateProfile body is large (~38 KB) — only ParDef/ParamMaps chunk names confirmed; inner schema TBD.
