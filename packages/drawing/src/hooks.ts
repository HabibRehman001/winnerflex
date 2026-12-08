/**
 * Document insert hooks after ImportGLTF land.
 * Behaviour: insertObjectSupplier → restoreSupplierValues → palette/materials.
 */

import type { DocumentModel, DocumentObjectRef, SceneObject } from "./document.js";
import { findObject, updateObject } from "./document.js";
import type { PaletteState } from "./decor.js";
import { pushPalette, resetUsedColors } from "./decor.js";

const DEFAULT_SUPPLIER = "No supplier";

export interface DocumentInsertHooks {
  insertObjectSupplier(obj: DocumentObjectRef): void;
  restoreSupplierValues(obj: DocumentObjectRef): void;
  pushMaterials(obj: DocumentObjectRef): void;
  pushPalette(obj: DocumentObjectRef): void;
  resetUsedColorList(): void;
}

export interface HookState {
  document: DocumentModel;
  palette: PaletteState;
}

/**
 * Mutable hook bag bound to a document + palette.
 * Callers read `.state` after a land sequence.
 */
export function createDocumentInsertHooks(
  initialDoc: DocumentModel,
  initialPalette: PaletteState = { colors: [], materials: [] },
): DocumentInsertHooks & { readonly state: HookState } {
  const state: HookState = {
    document: initialDoc,
    palette: initialPalette,
  };

  function requireObject(ref: DocumentObjectRef): SceneObject | undefined {
    return findObject(state.document, ref.id);
  }

  const hooks: DocumentInsertHooks & { readonly state: HookState } = {
    get state() {
      return state;
    },

    insertObjectSupplier(obj) {
      const existing = requireObject(obj);
      if (!existing) return;
      if (!existing.supplierHint) {
        state.document = updateObject(state.document, existing.id, {
          supplierHint: DEFAULT_SUPPLIER,
        });
      }
    },

    restoreSupplierValues(obj) {
      const existing = requireObject(obj);
      if (!existing) return;
      // Stub: re-affirm supplier label; real catalog restore comes later.
      state.document = updateObject(state.document, existing.id, {
        supplierHint: existing.supplierHint ?? DEFAULT_SUPPLIER,
      });
    },

    pushMaterials(obj) {
      const existing = requireObject(obj);
      if (!existing) return;
      const materials = existing.materialIds ?? [];
      let palette = state.palette;
      for (const m of materials) {
        if (!palette.materials.includes(m)) {
          palette = {
            ...palette,
            materials: [...palette.materials, m],
          };
        }
      }
      state.palette = palette;
      state.document = updateObject(state.document, existing.id, {
        materialIds: materials,
      });
    },

    pushPalette(obj) {
      const existing = requireObject(obj);
      if (!existing) return;
      let palette = state.palette;
      for (const c of existing.paletteIds ?? []) {
        palette = pushPalette(palette, c);
      }
      state.palette = palette;
      state.document = {
        ...state.document,
        usedColors: palette.colors,
      };
    },

    resetUsedColorList() {
      state.palette = resetUsedColors(state.palette);
      state.document = { ...state.document, usedColors: [] };
    },
  };

  return hooks;
}
