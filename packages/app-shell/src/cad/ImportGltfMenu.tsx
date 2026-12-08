import { useEffect, useRef, useState } from "react";
import {
  ensureCatalogAccessStarted,
  exportCatalogJsonFromAccess,
  importCatalogJsonFile,
  initCatalogAccess,
  resetCatalogToReSeed,
} from "./catalogAccessStore.js";
import { MenuItem, MenuPanel, MenuSeparator } from "./CadMenuPrimitives.js";
import { useEditStore } from "./editStore.js";
import { gltfAcceptAttr, probeGltfFiles } from "./gltfImport.js";
import { usePerspectiveStore } from "./perspectiveStore.js";
import { exportRoomJson } from "./exportCad.js";
import {
  addCorniceForWallCabinets,
  addEndFillersForSelection,
  addImportedGltf,
  addLightPelmetsForWallCabinets,
  addPlinthsUnderBaseCabinets,
  addSkirtingsAlongBaseRuns,
  addWallEndFillerForSelection,
  addWorktopCutoutFromAppliance,
  addWorktopCutoutFromPreset,
  addWorktopSpanningSelection,
  addWorktopWaterfall,
  alignSelectedCabinetsFlushFront,
  alignSelectedCabinetsToWallFace,
  alignSelectedCabinetsFaceAndFlushToWall,
  assignEdgeProfileToSelected,
  getWallFaceAlignRotate,
  toggleWallFaceAlignRotate,
  assignSplashPresetToSelected,
  autoFillRunGaps,
  autoGenerateCoveringRuns,
  autoGenerateWorktopRuns,
  deepenThinPlinthsInScene,
  deepenThinSkirtingsInScene,
  syncSkirtingWithPlinthHeightsInScene,
  deleteObjectById,
  distributeSelectedCabinetsEqualGaps,
  importRoomJsonFile,
  insertFillerBetweenSelection,
  listImportedModels,
  setSelectedId,
  useCadScene,
} from "./sceneStore.js";

/**
 * Design / Tools → Import glTF/GLB + list/select/delete imported models.
 * Ports the Codex live .gltf/.glb picker filter (companions allowed).
 * Also hosts catalog JSON import/export (ProductAccess).
 */
export function ImportGltfMenu({ onClose }: { onClose: () => void }) {
  const scene = useCadScene();
  const fileRef = useRef<HTMLInputElement>(null);
  const catalogImportRef = useRef<HTMLInputElement>(null);
  const roomImportRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const showToast = usePerspectiveStore((s) => s.showToast);

  const imported = listImportedModels();
  // Recompute when scene.objects identity changes.
  void scene.objects;

  useEffect(() => {
    const onImported = (ev: Event) => {
      const detail = (ev as CustomEvent<{ fileName?: string }>).detail;
      if (detail?.fileName) {
        showToast(`Imported ${detail.fileName}`);
      }
    };
    window.addEventListener("studiocad:gltf-imported", onImported);
    return () =>
      window.removeEventListener("studiocad:gltf-imported", onImported);
  }, [showToast]);

  const openPicker = () => {
    setError(null);
    fileRef.current?.click();
  };

  const onFilesPicked = (selection: FileList | null) => {
    const files = Array.from(selection ?? []);
    if (fileRef.current) fileRef.current.value = "";
    if (files.length === 0) return;
    setBusy(true);
    setError(null);
    void (async () => {
      try {
        const probe = await probeGltfFiles(files);
        addImportedGltf(probe);
        onClose();
      } catch (err) {
        const message =
          err instanceof Error ? err.message : "Could not import the model.";
        setError(message);
        showToast(`Import failed: ${message}`);
      } finally {
        setBusy(false);
      }
    })();
  };

  return (
    <MenuPanel>
      <MenuItem
        id="menu-tools-worktop-span"
        label="Add worktop (span cabinets)"
        onClick={() => {
          const id = addWorktopSpanningSelection();
          showToast(
            id
              ? "Added worktop spanning cabinets"
              : "No base cabinets to span",
          );
          onClose();
        }}
      />
      <MenuItem
        id="menu-tools-worktop-draw"
        label="Draw worktop rect…"
        onClick={() => {
          useEditStore.getState().setMode("draw-worktop");
          useEditStore.getState().setViewFocus("plan");
          showToast("Draw worktop: click two corners on Plan");
          onClose();
        }}
      />
      <MenuItem
        id="menu-tools-worktop-cutout"
        label="Add sink/hob cut-out from selection…"
        onClick={() => {
          const result = addWorktopCutoutFromAppliance();
          showToast(result.ok ? "Added worktop cut-out" : result.reason);
          onClose();
        }}
      />
      <MenuItem
        id="menu-tools-worktop-cutout-sink-single"
        label="Cut-out library: sink single…"
        onClick={() => {
          const result = addWorktopCutoutFromPreset("sink-single");
          showToast(
            result.ok ? "Added sink single cut-out" : result.reason,
          );
          onClose();
        }}
      />
      <MenuItem
        id="menu-tools-worktop-cutout-hob-600"
        label="Cut-out library: hob 600…"
        onClick={() => {
          const result = addWorktopCutoutFromPreset("hob-600");
          showToast(result.ok ? "Added hob 600 cut-out" : result.reason);
          onClose();
        }}
      />
      <MenuItem
        id="menu-tools-worktop-auto-run"
        label="Auto-generate worktop runs…"
        onClick={() => {
          const { added } = autoGenerateWorktopRuns();
          showToast(
            added > 0
              ? `Auto-generated ${added} worktop run${added === 1 ? "" : "s"}`
              : "No uncovered cabinet runs to cover",
          );
          onClose();
        }}
      />
      <MenuItem
        id="menu-tools-worktop-waterfall"
        label="Add waterfall (right end)…"
        onClick={() => {
          const result = addWorktopWaterfall(null, "maxX");
          showToast(
            result.ok
              ? "Added waterfall on right (+X) end"
              : result.reason,
          );
          onClose();
        }}
      />
      <MenuItem
        id="menu-tools-worktop-edge-bullnose"
        label="Edge profile: bullnose (selected)…"
        onClick={() => {
          const result = assignEdgeProfileToSelected("bullnose");
          showToast(
            result.ok ? "Edge profile: full bullnose" : result.reason,
          );
          onClose();
        }}
      />
      <MenuItem
        id="menu-tools-worktop-splash-upstand"
        label="Splash: upstand 100 mm (selected)…"
        onClick={() => {
          const result = assignSplashPresetToSelected("upstand-100");
          showToast(
            result.ok ? "Applied laminate upstand 100 mm" : result.reason,
          );
          onClose();
        }}
      />
      <MenuSeparator />
      <MenuItem
        id="menu-tools-plinths"
        label="Add plinths under base cabinets (runs)"
        onClick={() => {
          const { added } = addPlinthsUnderBaseCabinets({ asRuns: true });
          showToast(
            added > 0
              ? `Added ${added} plinth strip${added === 1 ? "" : "s"}`
              : "No base cabinets need plinths",
          );
          onClose();
        }}
      />
      <MenuItem
        id="menu-tools-plinths-deepen"
        label="Deepen thin plinths (→ 150 mm)"
        onClick={() => {
          const { updated } = deepenThinPlinthsInScene();
          showToast(
            updated > 0
              ? `Deepened ${updated} thin plinth${updated === 1 ? "" : "s"}`
              : "No thin plinths to deepen",
          );
          onClose();
        }}
      />
      <MenuItem
        id="menu-tools-skirtings"
        label="Add skirting / toe-kick along base runs"
        onClick={() => {
          const { added } = addSkirtingsAlongBaseRuns({
            asRuns: true,
            syncWithPlinthHeight: true,
          });
          showToast(
            added > 0
              ? `Added ${added} skirting strip${added === 1 ? "" : "s"}`
              : "No base cabinets need skirting",
          );
          onClose();
        }}
      />
      <MenuItem
        id="menu-tools-skirtings-deepen"
        label="Deepen thin skirting (→ 150 mm)"
        onClick={() => {
          const { updated } = deepenThinSkirtingsInScene();
          showToast(
            updated > 0
              ? `Deepened ${updated} skirting strip${updated === 1 ? "" : "s"}`
              : "No thin skirting to deepen",
          );
          onClose();
        }}
      />
      <MenuItem
        id="menu-tools-skirtings-sync"
        label="Sync skirting height with plinth"
        onClick={() => {
          const { updated } = syncSkirtingWithPlinthHeightsInScene();
          showToast(
            updated > 0
              ? `Synced ${updated} skirting height${updated === 1 ? "" : "s"}`
              : "No skirting to sync with plinth",
          );
          onClose();
        }}
      />
      <MenuItem
        id="menu-tools-filler-left"
        label="Add end filler (left)"
        onClick={() => {
          const { added } = addEndFillersForSelection("left");
          showToast(
            added > 0
              ? `Added ${added} filler${added === 1 ? "" : "s"}`
              : "Select a cabinet for end filler",
          );
          onClose();
        }}
      />
      <MenuItem
        id="menu-tools-filler-right"
        label="Add end filler (right)"
        onClick={() => {
          const { added } = addEndFillersForSelection("right");
          showToast(
            added > 0
              ? `Added ${added} filler${added === 1 ? "" : "s"}`
              : "Select a cabinet for end filler",
          );
          onClose();
        }}
      />
      <MenuItem
        id="menu-tools-filler-between"
        label="Insert filler between two cabinets…"
        onClick={() => {
          const r = insertFillerBetweenSelection();
          showToast(
            r.added > 0
              ? "Inserted gap filler"
              : (r.reason ?? "Could not insert filler"),
          );
          onClose();
        }}
      />
      <MenuItem
        id="menu-tools-filler-wall-left"
        label="Wall-end filler (left)"
        onClick={() => {
          const r = addWallEndFillerForSelection("left");
          showToast(
            r.added > 0
              ? `Added ${r.added} wall-end filler${r.added === 1 ? "" : "s"}`
              : (r.reason ?? "No wall-end gap"),
          );
          onClose();
        }}
      />
      <MenuItem
        id="menu-tools-filler-auto"
        label="Auto-fill run gaps"
        onClick={() => {
          const { added } = autoFillRunGaps();
          showToast(
            added > 0
              ? `Auto-added ${added} filler${added === 1 ? "" : "s"}`
              : "No run gaps to fill",
          );
          onClose();
        }}
      />
      <MenuItem
        id="menu-tools-align-flush"
        label="Align cabinets — flush fronts"
        onClick={() => {
          const { moved } = alignSelectedCabinetsFlushFront();
          showToast(
            moved > 0
              ? `Aligned ${moved} cabinet${moved === 1 ? "" : "s"}`
              : "Select 2+ cabinets to align",
          );
          onClose();
        }}
      />
      <MenuItem
        id="menu-tools-align-wall-face"
        label="Align cabinets — flush back to wall"
        onClick={() => {
          const { moved, reason } = alignSelectedCabinetsToWallFace();
          showToast(
            moved > 0
              ? `Flushed ${moved} cabinet${moved === 1 ? "" : "s"} to wall`
              : (reason ?? "Select cabinet(s) near a wall"),
          );
          onClose();
        }}
      />
      <MenuItem
        id="menu-tools-wall-face-rotate"
        label={
          getWallFaceAlignRotate()
            ? "Face wall when flushing — on ✓"
            : "Face wall when flushing — off"
        }
        onClick={() => {
          const on = toggleWallFaceAlignRotate();
          showToast(
            on
              ? "Face wall when flushing: on"
              : "Face wall when flushing: off (translate only)",
          );
          onClose();
        }}
      />
      <MenuItem
        id="menu-tools-align-face-and-flush"
        label="Align + face wall — rotate then flush"
        onClick={() => {
          const { moved, reason } = alignSelectedCabinetsFaceAndFlushToWall();
          showToast(
            moved > 0
              ? `Faced + flushed ${moved} cabinet${moved === 1 ? "" : "s"}`
              : (reason ?? "Select cabinet(s) near a wall"),
          );
          onClose();
        }}
      />
      <MenuItem
        id="menu-tools-distribute-gaps"
        label="Distribute cabinets — equal gaps"
        onClick={() => {
          const { moved } = distributeSelectedCabinetsEqualGaps();
          showToast(
            moved > 0
              ? `Distributed ${moved} cabinet${moved === 1 ? "" : "s"}`
              : "Select 3+ cabinets to distribute",
          );
          onClose();
        }}
      />
      <MenuItem
        id="menu-tools-place-corner"
        label="Place corner cabinet (L-snap)…"
        onClick={() => {
          useEditStore.getState().beginPlaceCornerCabinet();
          useEditStore.getState().setViewFocus("plan");
          showToast("Click near a wall corner on Plan to place L-corner");
          onClose();
        }}
      />
      <MenuItem
        id="menu-tools-cornice"
        label="Add cornice along wall-cabinet runs"
        onClick={() => {
          const { added } = addCorniceForWallCabinets({ asRuns: true });
          showToast(
            added > 0
              ? `Added ${added} cornice run${added === 1 ? "" : "s"}`
              : "No wall cabinets for cornice",
          );
          onClose();
        }}
      />
      <MenuItem
        id="menu-tools-light-pelmet"
        label="Add light pelmets along wall-cabinet runs"
        onClick={() => {
          const { added } = addLightPelmetsForWallCabinets({ asRuns: true });
          showToast(
            added > 0
              ? `Added ${added} pelmet run${added === 1 ? "" : "s"}`
              : "No wall cabinets for light pelmets",
          );
          onClose();
        }}
      />
      <MenuItem
        id="menu-tools-covering-auto"
        label="Auto covering runs (plinth + skirting + cornice + pelmet)"
        onClick={() => {
          const r = autoGenerateCoveringRuns();
          const n =
            r.plinths + r.skirtings + r.cornices + r.pelmets;
          showToast(
            n > 0
              ? `Coverings: ${r.plinths} plinth, ${r.skirtings} skirting, ${r.cornices} cornice, ${r.pelmets} pelmet`
              : "No coverings needed",
          );
          onClose();
        }}
      />
      <MenuSeparator />
      <div className="cad-menu-section-label">Catalog (ProductAccess)</div>
      <MenuItem
        id="menu-tools-catalog-import"
        label="Load catalog JSON…"
        onClick={() => {
          void initCatalogAccess().then(() => {
            catalogImportRef.current?.click();
          });
        }}
      />
      <MenuItem
        id="menu-tools-catalog-export"
        label="Export catalog JSON…"
        onClick={() => {
          void initCatalogAccess().then((pa) => {
            if (!pa) {
              showToast("Catalog not ready");
              return;
            }
            exportCatalogJsonFromAccess();
            showToast("Catalog JSON downloaded");
            onClose();
          });
        }}
      />
      <MenuItem
        id="menu-tools-catalog-reset"
        label="Reset catalog to RE seed"
        onClick={() => {
          void initCatalogAccess().then(() => {
            const result = resetCatalogToReSeed();
            showToast(
              result.ok
                ? `Catalog reset · ${result.articleCount} articles`
                : result.error,
            );
            onClose();
          });
        }}
      />
      <input
        ref={catalogImportRef}
        id="menu-tools-catalog-import-file"
        type="file"
        accept=".json,application/json"
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (!file) return;
          void (async () => {
            ensureCatalogAccessStarted();
            await initCatalogAccess();
            const mode = window.confirm(
              "Replace entire catalog?\nOK = replace, Cancel = merge by code",
            )
              ? "replace"
              : "merge";
            const result = await importCatalogJsonFile(file, mode);
            showToast(
              result.ok
                ? `Catalog ${mode} · ${result.articleCount} articles`
                : result.error,
            );
            onClose();
          })();
        }}
      />
      <MenuSeparator />
      <div className="cad-menu-section-label">Import / export</div>
      <MenuItem
        id="menu-import-gltf"
        label={busy ? "Importing…" : "Import glTF / GLB…"}
        disabled={busy}
        onClick={() => {
          openPicker();
        }}
      />
      <MenuItem
        id="menu-tools-import-room-json"
        label="Import room JSON…"
        onClick={() => roomImportRef.current?.click()}
      />
      <MenuItem
        id="menu-tools-export-room-json"
        label="Export room JSON…"
        onClick={() => {
          const name = exportRoomJson();
          showToast(`Downloaded ${name}`);
          onClose();
        }}
      />
      <input
        ref={fileRef}
        id="menu-import-gltf-file"
        type="file"
        accept={gltfAcceptAttr()}
        multiple
        hidden
        onChange={(e) => onFilesPicked(e.target.files)}
      />
      <input
        ref={roomImportRef}
        id="menu-tools-import-room-json-file"
        type="file"
        accept=".json,application/json"
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (!file) return;
          void (async () => {
            const mode = window.confirm(
              "Import room JSON?\n\nOK = replace walls + openings\nCancel = merge",
            )
              ? "replace"
              : "merge";
            const result = await importRoomJsonFile(file, mode);
            showToast(
              result.ok
                ? `Room JSON ${result.result.mode}: ${result.result.walls} walls, ${result.result.openings} openings`
                : `Room import failed: ${result.error}`,
            );
            onClose();
          })();
        }}
      />
      {error ? (
        <div className="cad-menu-hint is-error" role="alert">
          {error}
        </div>
      ) : null}
      <div className="cad-menu-hint" role="note">
        IFC export is Design → Export → IFC lite (not full BIM). SKP/DWG stub.
      </div>
      <MenuSeparator />
      <div className="cad-menu-section-label">Imported models</div>
      {imported.length === 0 ? (
        <div className="cad-menu-hint" role="status">
          None yet — import a .glb or .gltf
        </div>
      ) : (
        imported.map((obj) => {
          const selected = scene.selectedId === obj.id;
          return (
            <div
              key={obj.id}
              className={`cad-import-row${selected ? " is-selected" : ""}`}
            >
              <button
                type="button"
                className="cad-import-select"
                id={`import-select-${obj.id}`}
                title={obj.sourceFileName ?? obj.name}
                onMouseDown={(e) => {
                  e.preventDefault();
                  setSelectedId(obj.id);
                  window.dispatchEvent(
                    new CustomEvent("studiocad:plan-center-on", {
                      detail: {
                        x: obj.x + obj.width / 2,
                        y: obj.y + obj.depth / 2,
                        id: obj.id,
                      },
                    }),
                  );
                  onClose();
                }}
              >
                <span className="cad-import-name">{obj.name}</span>
                <span className="cad-import-meta">
                  {Math.round(obj.width)}×{Math.round(obj.depth)} mm
                </span>
              </button>
              <button
                type="button"
                className="cad-import-delete"
                id={`import-delete-${obj.id}`}
                title="Delete"
                onMouseDown={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  deleteObjectById(obj.id);
                }}
              >
                Delete
              </button>
            </div>
          );
        })
      )}
    </MenuPanel>
  );
}
