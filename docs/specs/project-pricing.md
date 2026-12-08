# Spec: Project I/O + pricing (open/save, min sales, discounts)

**Packages:** `packages/project`, `packages/pricing`  
**Product:** StudioCAD clean-room  
**Status:** Behavioral contract from RE (`winprj32.dll`, `winprice.dll`)  
**Finish note:** Spec authored **2026-11-25 00:23 PKT**

---

## Purpose

Define project open/save/close/import lifecycle with a **chunked stream** document format, plus offer pricing behaviours: totals recalculation, quote view values, minimum sales floor, stepped margins, and total-discount distribution.

---

## Public interfaces (TypeScript)

### Project (`packages/project`)

```ts
export interface ProjectRef {
  number: number;
  guid?: string;
}

export type OpenModeFlags = {
  /* opaque flags bag — cloud vs local branching */
  cloudActive?: boolean;
  internal?: number;
};

export interface ProjectManager {
  openProject(
    ref: ProjectRef,
    a: boolean,
    b: boolean,
    c: boolean,
    flags?: OpenModeFlags
  ): Promise<ProjectSession>;

  saveCurrentProject(alt?: MilieuAlternative | null, arg?: number): Promise<SaveResult>;

  closeProject(param1: boolean, teardownUi: boolean): Promise<CloseResult>;

  importProject(path: string, a?: number, b?: number): Promise<ProjectSession>;

  makeProjectFileName(projectNumber: number): string; // "H" + 7-digit zero pad + ".prj"
}

export interface ProjectSession {
  project: Project;
  setCurrent(): void;
}

export interface Project {
  ref: ProjectRef;
  description?: string;
  numberString?: string;
  dirty: boolean;
  milieus: MilieuAlternative[];
  collections: unknown[];
  quotationHeaders: QuotationHeader[]; // note: vendor typo "QutationHeaders"
  catalogs: unknown[];
  invoices: unknown[];
  settlements: unknown[];
  vatConfig: unknown;
  defaultSettlement?: unknown;
  supplierInfo?: unknown;
  maxQuotationRefs?: unknown;
  guid?: string;

  readFromStream(stream: ProjectStream): void;
  writeToStream(stream: ProjectStream): void;
  isDirty(): boolean;
  prepareVatConfiguration(): void;
  setCurrentAlternative(alt: MilieuAlternative): void;
}

export interface MilieuAlternative {
  dirty: boolean;
  isDirty(): boolean;
}

export interface QuotationHeader {
  id: string;
}

export interface ProjectStream {
  chunk(name: string, create: boolean, versionHint?: number): Chunk | null;
  deleteChunk(name: string): void;
  addChunk(name: string, data: unknown): void;
  locateChunk(name: string): Chunk | null; // missing → error "Cannot locate chunk :%s"
}

export interface Chunk {
  name: string;
  data: unknown;
}

export type SaveResult = { ok: boolean; skipped?: boolean; resultCode?: number };
export type CloseResult = { ok: boolean; projectNr?: number };
```

### Pricing (`packages/pricing`)

```ts
export interface Offer {
  recalcTotals(): void;
  getViewValue(code: OfferGetCode, arg: number, flag: boolean, ctx?: unknown): number;
  getOrderPrintSubTotal(filter?: SupplierPrintFilter): number;
  updateTotalDiscount(value: number, additive: boolean, toleranceGate: boolean): number;
  distributeDiscount(recalc: boolean, flag: boolean): void;
  data: OfferData;
}

export interface OfferData {
  getSetup(create: boolean): QuotationSetup;
}

export interface QuotationSetup {
  /** Total discount field (vendor +0x20) */
  totalDiscount: number;
  /** Dirty/flag dword; clear bit 1 (mask ~0x2) on discount update */
  flags: number;
}

export type OfferGetCode =
  | "cust_discount"
  | "additional_cost_sales"
  | "vat_group_sum"
  | "vat_group_sum_vat"
  | "subtotal"
  | number; // allow numeric vendor codes during port

export interface SupplierPrintFilter {
  supplier?: string;
  printItemGroup?: unknown;
  sortOrder?: number;
}

export interface ProfitAmounts {
  /**
   * Minimum sales floor.
   * percentOfBase: param_1; costSales optional; extra double param_3.
   * Null costSales → try fill helper; fail → +Infinity.
   */
  getMinSalesPrice(
    percentOfBase: number,
    costSales: CostSalesPrice | null,
    extra: number
  ): number;
}

export interface CostSalesPrice {
  cost: number;
  sales: number;
}

export interface MarginStepArray {
  /** Empty/negative → zero margin setting; else walk steps by threshold */
  getMarginValue(input: number): number;
}

export interface OfferItemGroup {
  recalcTotals(): void;
}
```

---

## Data models

### Project file naming

- Pattern: `H` + **7-digit zero-padded** number + `.prj` (e.g. `H0000123.prj`).
- Additional wildcards observed: `H%ld.PRJ`, `\H*.PRJ`.

### Stream chunk set (read ↔ write)

| Chunk name | Read | Write |
| --- | --- | --- |
| `_FixedRecord` | header | via GUID / project ref helpers |
| `NumberString` | yes | `Chunk(..., true, -1)` |
| `Description` | yes | same |
| `SupplierInfo` | yes | DeleteChunk (rewrite path) |
| `Milieus` | yes | Chunk create |
| `Collections` | yes | Chunk create |
| `QutationHeaders` | yes | Chunk create (**preserve spelling** for interop; StudioCAD may alias `QuotationHeaders`) |
| `Catalogs` | yes | DeleteChunk → rebuild AddChunk |
| `Invoices` | yes | DeleteChunk → AddChunk |
| `Settlements` | yes | DeleteChunk → AddChunk |
| `VATConfig` | yes | DeleteChunk → AddChunk |
| `DefaultSettlement` | yes | DeleteChunk → AddChunk |
| `MaxQuotationRefs` | — | DeleteChunk on write path |

### Pricing behaviours

| API | Behaviour |
| --- | --- |
| `recalcTotals` | Walk primary + side item groups; update VAT basis; guard null sum data |
| `getViewValue` | Switch on code → customer discount / additional-cost sales / VAT aggregates / subtotals |
| `getOrderPrintSubTotal` | Validate supplier + print group + sort order; else illegal-params |
| `getMinSalesPrice` | Base + `(percent/100)*base`; optional 5-band uplift when settings flag==1 and band delta > 0.002; null input → Infinity |
| `updateTotalDiscount` | If tolerance gate and Δ&lt;0.1 (and additive edge) → return **-1**; else add or replace setup.totalDiscount; clear flag bit; `distributeDiscount(true,false)`; return 0 |
| `getMarginValue` | Stepped thresholds; NaN → 0 |

---

## Sequence notes

### Open

```
openProject(ref, …):
  log initiate
  validate params
  if cloudActive → cloud project path
  else local storage Get / SetCurrent / SetStorageEntry
  on success: prepareVatConfiguration(); optional SetCurrentAlternative
```

### Save

```
saveCurrentProject(alt, …):
  if readonly or (!proj.dirty && !alt.dirty) → skip
  if proj.dirty → update local/cloud cache
  if alt dirty / backup → alt save path
  return result code
```

### Close

```
closeProject(a, teardownUi):
  CloseProjectEntry…
  SetCurrentProject(null)
  if teardownUi → dispose main form helpers
```

### Import

```
importProject(path, …):
  file dialog / registry directories
  allocate number (GetNextPrjNum / exist checks)
  cloud gate if active
  build Project, set refs, UpdateSupplierInfoList, SetCurrent
  optional delete current before import
```

### Discount update

```
updateTotalDiscount(v, additive, gate):
  setup = data.getSetup(true)
  if gate && |setup.totalDiscount - v| < 0.1 && !(additive && |v| >= 0.1):
    return -1
  setup.totalDiscount = additive ? setup.totalDiscount + v : v
  clear bit1 on setup.flags
  distributeDiscount(true, false)
  return 0
```

---

## RE evidence links

| Artifact | Role |
| --- | --- |
| `iso_re_artifacts/BINARY_RE_WINPRJ_WINPRICE.md` | Full domain report |
| `…/ghidra_out/winprj32_OpenProject_0x1030dfa0.c` | Open |
| `…/ghidra_out/winprj32_SaveCurrentProject_0x102f4920.c` | Save |
| `…/ghidra_out/winprj32_CloseProject_0x1030dc50.c` | Close |
| `…/ghidra_out/winprj32_ImportProject_0x102f5d70.c` | Import |
| `…/ghidra_out/winprj32_ReadProjectFromStream_0x1032e4f0.c` | Read chunks |
| `…/ghidra_out/winprj32_WriteProjectToStream_0x103286d0.c` | Write chunks |
| `…/ghidra_out/winprj32_MakeProjectFileName_0x10271160.c` | `H%07ld.prj` |
| `…/ghidra_out/winprice_RecalcTotals_0x101cf010.c` | Totals |
| `…/ghidra_out/winprice_GetViewValue_0x101d66f0.c` | Quote view |
| `…/ghidra_out/winprice_GetMinSalesPrice_0x1021ead0.c` | Min sales |
| `…/ghidra_out/winprice_UpdateTotalDiscount_0x101ca550.c` | Discount |
| `…/ghidra_out/winprice_GetMarginValue_0x1021ff00.c` | Margin steps |
| Citations | Open `0x1030dfa0`; WriteStream `0x103286d0`; MinSales `0x1021ead0`; UpdateTotalDiscount `0x101ca550` |

---

## Open unknowns

1. Exact binary layout of each project chunk (beyond names) — design StudioCAD JSON/MessagePack chunks with optional `.prj` importer later.
2. Full `TOfferGetCode` numeric enum mapping.
3. Five-band min-sales uplift coefficients source (`settings +0x280+0x78`) — expose as configurable ProfitSettings.
4. `DistributeDiscount` body not fully specified here — must redistribute line/group discounts after total change.
5. CloudProjects branch internals (deferred to render-bridge / cloud stubs).
6. Queued symbols: `UpdateDiscountValues@TPhProject`, item-group `RecalcTotals`, `GetQuotationRemainingDiscount`.
