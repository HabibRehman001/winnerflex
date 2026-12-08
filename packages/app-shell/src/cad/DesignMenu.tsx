import { useRef } from "react";
import {
  ensureCatalogAccessStarted,
  exportCatalogJsonFromAccess,
  importCatalogJsonFile,
  initCatalogAccess,
  resetCatalogToReSeed,
} from "./catalogAccessStore.js";
import { MenuItem, MenuPanel, MenuSeparator } from "./CadMenuPrimitives.js";
import { openArrayAlongWallDialog } from "./ArrayAlongWallDialog.js";
import { openBulkArticleReplaceDialog } from "./BulkArticleReplaceDialog.js";
import { openCncNestDialog } from "./CncNestDialog.js";
import { openInstallDimStyleDialog } from "./InstallDimStyleDialog.js";
import {
  exportAllTechPack,
  exportBomCsv,
  exportCncCsv,
  exportCoveringPlanSheet,
  exportDeliveryChecklistPack,
  exportFittingPlanCsv,
  exportFittingPlanSheet,
  exportInstallCsv,
  printDeliveryChecklistPack,
  printFittingPlanSheet,
  exportPlanDxf,
  exportPlanPng,
  exportPrintSheets,
  exportRoomJson,
  exportSceneGltf,
  exportSceneIfcWithOriginPrompt,
  exportSceneJson,
  exportTechSheet,
  exportWorktopManufacturingSheet,
  exportWorktopPlanSheet,
  openBomPanel,
  printAllTechPack,
  printSheets,
  printTechSheet,
  printWorktopManufacturingSheet,
  TECH_PACK_HONESTY,
} from "./exportCad.js";
import {
  exportHardwareFittingsCsv,
  exportHardwareFittingsSheet,
  openHardwareFittingsPanel,
  printHardwareFittingsSheet,
} from "./hardwareFittings.js";
import {
  buildLoadCalc,
  exportLoadCalcCsv,
  exportLoadCalcSheet,
  LOAD_CALC_HONESTY,
  loadCalcToastMessage,
  printLoadCalcSheet,
} from "./loadCalc.js";
import {
  BUILTIN_LAYER_PRESETS,
  LAYER_PRESET_HONESTY,
  LAYER_PRESET_LABELS,
  TECH_SHEET_TEMPLATE_IDS,
  TECH_SHEET_TEMPLATE_LABELS,
  type BuiltinLayerPresetId,
  type TechSheetTemplateId,
  listLayerPresets,
} from "./layerPresets.js";
import { SPACE_BOOKMARK_HONESTY } from "./cadSpaces.js";
import {
  BUILTIN_INSTALL_DIM_STYLES,
  INSTALL_DIM_STYLE_HONESTY,
  INSTALL_DIM_STYLE_LABELS,
  listInstallDimStyles,
  type BuiltinInstallDimStyleId,
} from "./installDimStyles.js";
import { useGlobalSettingsStore } from "./globalSettingsStore.js";
import { goToWorkflowStage } from "./workflowNavigation.js";
import { usePerspectiveStore } from "./perspectiveStore.js";
import { getRecentProjects } from "./projectFile.js";
import {
  addDesignAlternative,
  copyCurrentProjectDownload,
  copyDesignIntoProjectFile,
  deleteDesignAlternative,
  duplicateDesignAlternative,
  importDesignFromProjectFile,
  newProject,
  renameDesignAlternative,
  saveProject,
  saveProjectAs,
  switchDesignAlternative,
  useProjectStatus,
} from "./projectStore.js";
import {
  addWallFeatureOnSelectedWall,
  addWallSkirtingOnAllWalls,
  addWallSkirtingOnSelectedWall,
  addWorktopCutoutFromPreset,
  alignSelectedCabinetsToWallFace,
  alignSelectedCabinetsFaceAndFlushToWall,
  applyInstallDimStyle,
  applyLayerPreset,
  applySpaceBookmark,
  getWallFaceAlignRotate,
  toggleWallFaceAlignRotate,
  assignEdgeProfileToSelected,
  assignSplashPresetToSelected,
  clearAnnotations,
  clashToastMessage,
  designCheckToastMessage,
  applyRoomTemplate,
  clearPlanImageUnderlay,
  deleteSpaceBookmark,
  importDxfFile,
  importPlanImageUnderlayFile,
  importRoomJsonFile,
  listRoomTemplates,
  listSpaceBookmarks,
  patchPlanImageUnderlay,
  renumberPositionNumbers,
  resetDemoKitchen,
  runClashDetection,
  runDesignCheck,
  saveCurrentLayersAsPreset,
  saveInstallDimStylePreset,
  saveSpaceBookmark,
  setProjectName,
  toggleAnnotationsLayer,
  togglePositionNumbersVisible,
  useCadScene,
} from "./sceneStore.js";
import {
  WORKTOP_CUTOUT_CATALOGUE,
  WORKTOP_CUTOUT_HONESTY,
  WORKTOP_EDGE_PROFILE_CATALOGUE,
  WORKTOP_EDGE_SPLASH_HONESTY,
  WORKTOP_MANUFACTURING_HONESTY,
  WORKTOP_SPLASH_CATALOGUE,
} from "./worktop.js";
import {
  DXF_IMPORT_HONESTY,
  dxfAcceptAttr,
} from "./dxfImport.js";
import { useEditStore } from "./editStore.js";
import {
  denyUnlessFeature,
  isFeatureEnabled,
  type FeatureFlagId,
} from "./featureFlagsStore.js";
import {
  DELIVERY_CHECKLIST_HONESTY,
  useShellModulesStore,
} from "./shellModulesStore.js";

function Icon({ children }: { children: string }) {
  return <span className="cad-menu-glyph">{children}</span>;
}

export function DesignMenu({
  onClose,
  onOpenProject,
  onImportGltf,
}: {
  onClose: () => void;
  onOpenProject: () => void;
  onImportGltf?: () => void;
}) {
  const scene = useCadScene();
  const projectStatus = useProjectStatus();
  const showToast = usePerspectiveStore((s) => s.showToast);
  const setMode = useEditStore((s) => s.setMode);
  const setViewFocus = useEditStore((s) => s.setViewFocus);
  const posVisible =
    scene.layers.positionNumbers !== false &&
    scene.positionNumbers?.visible !== false;
  const getOfferPricingState = useShellModulesStore(
    (s) => s.getOfferPricingState,
  );
  const openShellModule = useShellModulesStore((s) => s.open);
  const openCrmTab = useShellModulesStore((s) => s.openCrmTab);
  const openBrandingSettings = useShellModulesStore(
    (s) => s.openBrandingSettings,
  );
  const openBackupVault = useShellModulesStore((s) => s.openBackupVault);
  const openGlobalSettings = useGlobalSettingsStore((s) => s.openDialog);
  const catalogImportRef = useRef<HTMLInputElement>(null);
  const roomImportRef = useRef<HTMLInputElement>(null);
  const dxfImportRef = useRef<HTMLInputElement>(null);
  const planUnderlayRef = useRef<HTMLInputElement>(null);
  const copyDesignTargetRef = useRef<HTMLInputElement>(null);
  const importDesignRef = useRef<HTMLInputElement>(null);
  const recent = projectStatus.recent?.length
    ? projectStatus.recent
    : getRecentProjects();

  const done = (fn: () => void) => {
    fn();
    onClose();
  };

  const toast = (text: string) => showToast(text);
  const gated = (flag: FeatureFlagId, run: () => void) => {
    const denied = denyUnlessFeature(flag);
    if (denied) {
      toast(denied);
      return;
    }
    run();
  };

  return (
    <MenuPanel>
      <MenuItem
        id="menu-design-new"
        label="New project"
        shortcut="Ctrl+N"
        icon={<Icon>＋</Icon>}
        onClick={() => done(() => newProject())}
      />
      <MenuItem
        id="menu-design-rename"
        label="Rename project…"
        icon={<Icon>✎</Icon>}
        onClick={() =>
          done(() => {
            const name = window.prompt("Project name", scene.projectName);
            if (name == null) return;
            setProjectName(name);
          })
        }
      />
      <MenuItem
        id="menu-design-open"
        label="Open…"
        shortcut="Ctrl+O"
        icon={<Icon>📂</Icon>}
        onClick={() => {
          onOpenProject();
          onClose();
        }}
      />
      <MenuItem
        id="menu-design-save"
        label={projectStatus.dirty ? "Save *" : "Save"}
        shortcut="Ctrl+S"
        icon={<Icon>💾</Icon>}
        onClick={() => done(() => saveProject())}
      />
      <MenuItem
        id="menu-design-save-as"
        label="Save As…"
        shortcut="Ctrl+Shift+S"
        icon={<Icon>💾</Icon>}
        onClick={() => done(() => saveProjectAs())}
      />
      <MenuItem
        id="menu-design-copy-project"
        label="Copy project…"
        icon={<Icon>⧉</Icon>}
        onClick={() =>
          done(() => {
            if (copyCurrentProjectDownload()) {
              toast("Project copy downloaded (local only — not Flex Cloud)");
            }
          })
        }
      />
      <MenuItem
        id="menu-design-backup-vault"
        label="Local backup vault…"
        icon={<Icon>⏱</Icon>}
        onClick={() => done(() => openBackupVault())}
      />
      <MenuItem
        id="menu-design-branding"
        label="Presentation branding / title block…"
        icon={<Icon>🏷</Icon>}
        onClick={() => done(() => openBrandingSettings())}
      />
      <MenuItem
        id="menu-design-global-settings"
        label="Global settings (units / snap / locale)…"
        icon={<Icon>⚙</Icon>}
        onClick={() => done(() => openGlobalSettings())}
      />
      <MenuSeparator />
      <MenuItem
        id="menu-design-alternatives"
        label="Design alternatives"
        icon={<Icon>⧉</Icon>}
        submenu={
          <>
            {(projectStatus.alternatives.length
              ? projectStatus.alternatives
              : [
                  {
                    id: "alt-1",
                    name: "Design 1",
                    dirty: false,
                    active: true,
                  },
                ]
            ).map((alt) => (
              <MenuItem
                key={alt.id}
                id={`menu-design-alt-${alt.id}`}
                label={`${alt.active ? "● " : ""}${alt.name}${alt.dirty ? " *" : ""}`}
                onClick={() =>
                  done(() => {
                    if (!alt.active) switchDesignAlternative(alt.id);
                  })
                }
              />
            ))}
            <MenuSeparator />
            <MenuItem
              id="menu-design-alt-add"
              label="New alternative…"
              onClick={() =>
                done(() => {
                  const name = window.prompt(
                    "New design alternative name",
                    `Design ${(projectStatus.alternatives.length || 1) + 1}`,
                  );
                  if (name == null) return;
                  addDesignAlternative(name.trim() || undefined);
                })
              }
            />
            <MenuItem
              id="menu-design-alt-duplicate"
              label="Duplicate active"
              onClick={() => done(() => duplicateDesignAlternative())}
            />
            <MenuItem
              id="menu-design-alt-copy-into"
              label="Copy active into project file…"
              onClick={() => {
                copyDesignTargetRef.current?.click();
                onClose();
              }}
            />
            <MenuItem
              id="menu-design-alt-import"
              label="Import design from project…"
              onClick={() => {
                importDesignRef.current?.click();
                onClose();
              }}
            />
            <MenuItem
              id="menu-design-alt-rename"
              label="Rename active…"
              onClick={() => done(() => renameDesignAlternative())}
            />
            <MenuItem
              id="menu-design-alt-delete"
              label="Move active to trash…"
              disabled={(projectStatus.alternatives.length || 1) <= 1}
              onClick={() => done(() => deleteDesignAlternative())}
            />
          </>
        }
      />
      {onImportGltf ? (
        <MenuItem
          id="menu-design-import-gltf"
          label="Import glTF / GLB…"
          icon={<Icon>⇩</Icon>}
          onClick={() => {
            onImportGltf();
            onClose();
          }}
        />
      ) : null}
      <MenuItem
        id="menu-design-room-templates"
        label="Room templates"
        icon={<Icon>□</Icon>}
        submenu={
          <>
            {listRoomTemplates().map((t) => (
              <MenuItem
                key={t.id}
                id={`menu-design-template-${t.id}`}
                label={t.name}
                onClick={() =>
                  done(() => {
                    const ok = applyRoomTemplate(t.id);
                    toast(
                      ok
                        ? `Applied “${t.name}” to active space`
                        : "Room template cancelled",
                    );
                  })
                }
              />
            ))}
            <MenuSeparator />
            <MenuItem
              id="menu-design-templates-honesty"
              label="Local starters — not manufacturer library"
              disabled
              onClick={() => undefined}
            />
          </>
        }
      />
      <MenuItem
        id="menu-design-import-room-json"
        label="Import room JSON…"
        icon={<Icon>⇩</Icon>}
        onClick={() => roomImportRef.current?.click()}
      />
      <MenuItem
        id="menu-design-import-plan-underlay"
        label="Import plan underlay image…"
        icon={<Icon>🖼</Icon>}
        onClick={() => planUnderlayRef.current?.click()}
      />
      <MenuItem
        id="menu-design-plan-underlay-toggle"
        label={
          scene.planUnderlay?.visible === false
            ? "Show plan underlay"
            : "Hide plan underlay"
        }
        disabled={!scene.planUnderlay}
        onClick={() =>
          done(() => {
            if (!scene.planUnderlay) return;
            const nextVisible = scene.planUnderlay.visible === false;
            patchPlanImageUnderlay({ visible: nextVisible });
            toast(nextVisible ? "Plan underlay shown" : "Plan underlay hidden");
          })
        }
      />
      <MenuItem
        id="menu-design-plan-underlay-calibrate"
        label="Calibrate underlay scale…"
        disabled={!scene.planUnderlay || scene.planUnderlay.locked === true}
        onClick={() =>
          done(() => {
            if (!scene.planUnderlay) return;
            if (scene.planUnderlay.locked) {
              toast("Unlock plan underlay to calibrate scale");
              return;
            }
            setViewFocus("plan");
            setMode("calibrate-underlay");
            toast("Calibrate underlay — two clicks on known length, then enter mm");
          })
        }
      />
      <MenuItem
        id="menu-design-plan-underlay-pan"
        label="Pan plan underlay…"
        disabled={!scene.planUnderlay || scene.planUnderlay.locked === true}
        onClick={() =>
          done(() => {
            if (!scene.planUnderlay) return;
            if (scene.planUnderlay.locked) {
              toast("Unlock plan underlay to pan");
              return;
            }
            setViewFocus("plan");
            setMode("pan-underlay");
            toast("Pan underlay — drag on the image to offset");
          })
        }
      />
      <MenuItem
        id="menu-design-plan-underlay-lock"
        label={
          scene.planUnderlay?.locked
            ? "Unlock plan underlay"
            : "Lock plan underlay"
        }
        disabled={!scene.planUnderlay}
        onClick={() =>
          done(() => {
            if (!scene.planUnderlay) return;
            const nextLocked = !scene.planUnderlay.locked;
            patchPlanImageUnderlay({ locked: nextLocked });
            toast(nextLocked ? "Plan underlay locked" : "Plan underlay unlocked");
          })
        }
      />
      <MenuItem
        id="menu-design-plan-underlay-clear"
        label="Clear plan underlay"
        disabled={!scene.planUnderlay}
        onClick={() =>
          done(() => {
            clearPlanImageUnderlay();
            toast("Plan underlay cleared");
          })
        }
      />
      <MenuItem
        id="menu-design-import-dxf"
        label={
          isFeatureEnabled("dxf")
            ? "Import DXF… (lite)"
            : "Import DXF… (flag off)"
        }
        icon={<Icon>⇩</Icon>}
        onClick={() =>
          gated("dxf", () => {
            dxfImportRef.current?.click();
          })
        }
      />
      <input
        ref={copyDesignTargetRef}
        id="menu-design-copy-design-target-file"
        type="file"
        accept=".studiocad.json,.json,.scproj,application/json"
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (!file) return;
          void copyDesignIntoProjectFile(file).then((ok) => {
            toast(
              ok
                ? `Design copied into ${file.name} (local download — not Flex Cloud)`
                : "Copy design into project failed",
            );
          });
        }}
      />
      <input
        ref={importDesignRef}
        id="menu-design-import-design-file"
        type="file"
        accept=".studiocad.json,.json,.scproj,application/json"
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (!file) return;
          void importDesignFromProjectFile(file).then((ok) => {
            toast(
              ok
                ? `Design imported from ${file.name} (local only)`
                : "Import design failed",
            );
          });
        }}
      />
      <input
        ref={roomImportRef}
        id="menu-design-import-room-json-file"
        type="file"
        accept=".json,application/json"
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (!file) return;
          void (async () => {
            const mode = window.confirm(
              "Import room JSON into the active scene?\n\n" +
                "OK = replace walls + openings (keep furniture)\n" +
                "Cancel = merge (append walls + openings)\n\n" +
                "Schema: studiocad.room/v1 — walls / openings / room height only.",
            )
              ? "replace"
              : "merge";
            const result = await importRoomJsonFile(file, mode);
            if (result.ok) {
              toast(
                `Room JSON ${result.result.mode}: ${result.result.walls} walls, ${result.result.openings} openings`,
              );
            } else {
              toast(`Room import failed: ${result.error}`);
            }
            onClose();
          })();
        }}
      />
      <input
        ref={planUnderlayRef}
        id="menu-design-import-plan-underlay-file"
        type="file"
        accept="image/png,image/jpeg,image/webp,image/*,.png,.jpg,.jpeg,.webp,.pdf,application/pdf"
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (!file) return;
          void (async () => {
            const result = await importPlanImageUnderlayFile(file);
            if (result.ok) {
              toast(
                `Plan underlay imported (${file.name}) — local image only, not LiDAR/Scan`,
              );
            } else {
              toast(`Plan underlay failed: ${result.error}`);
            }
            onClose();
          })();
        }}
      />
      <input
        ref={dxfImportRef}
        id="menu-design-import-dxf-file"
        type="file"
        accept={dxfAcceptAttr()}
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (!file) return;
          void (async () => {
            const asWalls = window.confirm(
              "Import ASCII DXF (R12 lite) into the active scene?\n\n" +
                "OK = LINE / LWPOLYLINE / POLYLINE → room walls (append)\n" +
                "Cancel = annotation underlay (pen strokes)\n\n" +
                DXF_IMPORT_HONESTY,
            );
            const result = await importDxfFile(
              file,
              asWalls ? "walls" : "underlay",
            );
            if (result.ok) {
              const r = result.result;
              const bits =
                r.mode === "walls"
                  ? `${r.walls} walls`
                  : `${r.annotations} underlay strokes`;
              toast(
                `DXF import (${r.mode}): ${bits}` +
                  (r.skipped ? ` · ${r.skipped} skipped` : "") +
                  ` — ${DXF_IMPORT_HONESTY}`,
              );
            } else {
              toast(`DXF import failed: ${result.error}`);
            }
            onClose();
          })();
        }}
      />
      <MenuSeparator />
      <MenuItem
        id="menu-design-recent"
        label="Recent projects"
        icon={<Icon>⏱</Icon>}
        disabled={recent.length === 0}
        submenu={
          recent.length === 0 ? undefined : (
            <div className="cad-menu-dropdown cad-menu-dropdown-rich">
              {recent.map((r) => (
                <MenuItem
                  key={r.id}
                  id={`menu-design-recent-${r.id}`}
                  label={r.name}
                  shortcut={r.fileName}
                  disabled
                  onClick={() => undefined}
                />
              ))}
              <div className="cad-menu-hint" role="note">
                Stub — re-open via Open…
              </div>
            </div>
          )
        }
      />
      <MenuSeparator />
      <MenuItem
        id="menu-design-bom"
        label="BOM…"
        icon={<Icon>☰</Icon>}
        onClick={() => done(() => openBomPanel())}
      />
      <MenuItem
        id="menu-design-hardware"
        label="Hardware / fittings…"
        icon={<Icon>🔩</Icon>}
        submenu={
          <>
            <MenuItem
              id="menu-design-hardware-panel"
              label="Open pack panel"
              onClick={() => done(() => openHardwareFittingsPanel())}
            />
            <MenuItem
              id="menu-design-hardware-csv"
              label="Export hardware CSV"
              onClick={() =>
                done(() => {
                  const name = exportHardwareFittingsCsv();
                  toast(`Downloaded ${name}`);
                })
              }
            />
            <MenuItem
              id="menu-design-hardware-sheet"
              label="Export hardware sheet"
              onClick={() =>
                done(() => {
                  const name = exportHardwareFittingsSheet();
                  toast(`Downloaded ${name}`);
                })
              }
            />
            <MenuItem
              id="menu-design-hardware-print"
              label="Print hardware sheet…"
              onClick={() => done(() => printHardwareFittingsSheet())}
            />
            <div className="cad-menu-hint" role="note">
              Local rules — not BTR; separate from quote BOM
            </div>
          </>
        }
      />
      <MenuItem
        id="menu-design-install"
        label="Install"
        icon={<Icon>⚡</Icon>}
        submenu={
          <>
            <MenuItem
              id="menu-design-install-load-html"
              label="Load calc HTML…"
              onClick={() =>
                done(() => {
                  const name = exportLoadCalcSheet();
                  toast(`${name} — ${LOAD_CALC_HONESTY}`);
                })
              }
            />
            <MenuItem
              id="menu-design-install-load-csv"
              label="Load calc CSV…"
              onClick={() =>
                done(() => {
                  const name = exportLoadCalcCsv();
                  const msg = loadCalcToastMessage(buildLoadCalc());
                  toast(`${name} · ${msg}`);
                })
              }
            />
            <MenuItem
              id="menu-design-install-load-print"
              label="Print load calc…"
              onClick={() =>
                done(() => {
                  printLoadCalcSheet();
                  toast(loadCalcToastMessage(buildLoadCalc()));
                })
              }
            />
            <MenuSeparator />
            <MenuItem
              id="menu-design-install-list-csv"
              label="Install list CSV"
              onClick={() =>
                done(() => {
                  exportInstallCsv();
                  toast("Install list CSV downloaded");
                })
              }
            />
            <MenuItem
              id="menu-design-install-fitting-csv"
              label="Fitting-plan CSV"
              onClick={() =>
                done(() => {
                  exportFittingPlanCsv();
                  toast("Fitting-plan CSV downloaded");
                })
              }
            />
            <MenuItem
              id="menu-design-install-fitting-html"
              label="Fitting-plan HTML"
              onClick={() =>
                done(() => {
                  const name = exportFittingPlanSheet();
                  toast(`Downloaded ${name}`);
                })
              }
            />
            <MenuItem
              id="menu-design-install-fitting-print"
              label="Print fitting-plan…"
              onClick={() => done(() => printFittingPlanSheet())}
            />
            <MenuSeparator />
            <MenuItem
              id="menu-design-install-dim-styles"
              label="Dim / leader styles"
              submenu={
                <>
                  {BUILTIN_INSTALL_DIM_STYLES.map((p) => (
                    <MenuItem
                      key={p.id}
                      id={`menu-design-install-dim-${p.id}`}
                      label={
                        INSTALL_DIM_STYLE_LABELS[
                          p.id as BuiltinInstallDimStyleId
                        ] ?? p.name
                      }
                      checked={
                        (scene.activeInstallDimStyleId ?? "standard") === p.id
                      }
                      onClick={() =>
                        done(() => {
                          applyInstallDimStyle(p.id);
                          toast(`Install dim style: ${p.name}`);
                        })
                      }
                    />
                  ))}
                  {listInstallDimStyles(scene.installDimStyleLibrary)
                    .filter((p) => !p.builtin)
                    .map((p) => (
                      <MenuItem
                        key={p.id}
                        id={`menu-design-install-dim-custom-${p.id}`}
                        label={p.name}
                        checked={
                          (scene.activeInstallDimStyleId ?? "standard") ===
                          p.id
                        }
                        onClick={() =>
                          done(() => {
                            applyInstallDimStyle(p.id);
                            toast(`Install dim style: ${p.name}`);
                          })
                        }
                      />
                    ))}
                  <MenuSeparator />
                  <MenuItem
                    id="menu-design-install-dim-manage"
                    label="Manage dim styles…"
                    onClick={() =>
                      done(() => {
                        openInstallDimStyleDialog();
                      })
                    }
                  />
                  <div className="cad-menu-hint" role="note">
                    {INSTALL_DIM_STYLE_HONESTY}
                  </div>
                </>
              }
            />
            <div className="cad-menu-hint" role="note">
              Load sheets are heuristic — not certified engineering
            </div>
          </>
        }
      />
      <MenuItem
        id="menu-design-delivery"
        label="Delivery / install checklist"
        icon={<Icon>✓</Icon>}
        submenu={
          <>
            <MenuItem
              id="menu-design-delivery-open"
              label="Open checklist (Ordering)…"
              onClick={() =>
                done(() => {
                  openShellModule("ordering");
                  window.setTimeout(() => {
                    document
                      .getElementById("order-delivery-checklist")
                      ?.scrollIntoView({
                        behavior: "smooth",
                        block: "nearest",
                      });
                  }, 80);
                })
              }
            />
            <MenuItem
              id="menu-design-delivery-print"
              label="Print checklist pack…"
              onClick={() =>
                done(() => {
                  printDeliveryChecklistPack(scene);
                  toast(`Checklist print · ${DELIVERY_CHECKLIST_HONESTY}`);
                })
              }
            />
            <MenuItem
              id="menu-design-delivery-html"
              label="Download checklist HTML"
              onClick={() =>
                done(() => {
                  const name = exportDeliveryChecklistPack(scene);
                  toast(`Downloaded ${name}`);
                })
              }
            />
            <div className="cad-menu-hint" role="note">
              {DELIVERY_CHECKLIST_HONESTY}
            </div>
          </>
        }
      />
      <MenuItem
        id="menu-design-wall-features"
        label="Feature panels / rails / wall skirting"
        icon={<Icon>▮</Icon>}
        submenu={
          <>
            <MenuItem
              id="menu-design-add-wall-skirting"
              label="Add wall skirting on active wall"
              onClick={() =>
                done(() => {
                  const ids = addWallSkirtingOnSelectedWall();
                  showToast(
                    ids.length > 0
                      ? `Added ${ids.length} wall skirting strip${ids.length === 1 ? "" : "s"}`
                      : "Select a wall first (or wall fully open)",
                  );
                })
              }
            />
            <MenuItem
              id="menu-design-add-wall-skirting-all"
              label="Add wall skirting on all walls"
              onClick={() =>
                done(() => {
                  const { added } = addWallSkirtingOnAllWalls();
                  showToast(
                    added > 0
                      ? `Added ${added} wall skirting strip${added === 1 ? "" : "s"}`
                      : "All walls already have wall skirting",
                  );
                })
              }
            />
            <MenuItem
              id="menu-design-add-dado"
              label="Add dado rail on active wall"
              onClick={() =>
                done(() => {
                  const id = addWallFeatureOnSelectedWall("dadoRail");
                  showToast(id ? "Added dado rail" : "Select a wall first");
                })
              }
            />
            <MenuItem
              id="menu-design-add-picture-rail"
              label="Add picture rail on active wall"
              onClick={() =>
                done(() => {
                  const id = addWallFeatureOnSelectedWall("pictureRail");
                  showToast(id ? "Added picture rail" : "Select a wall first");
                })
              }
            />
            <MenuItem
              id="menu-design-add-feature-panel"
              label="Add feature panel on active wall"
              onClick={() =>
                done(() => {
                  const id = addWallFeatureOnSelectedWall("featurePanel");
                  showToast(id ? "Added feature panel" : "Select a wall first");
                })
              }
            />
          </>
        }
      />
      <MenuItem
        id="menu-design-worktop-edge-splash"
        label="Worktop edge / splash…"
        icon={<Icon>▭</Icon>}
        submenu={
          <>
            <MenuItem
              id="menu-design-worktop-edge-honesty"
              label={WORKTOP_EDGE_SPLASH_HONESTY}
              disabled
            />
            <MenuSeparator />
            {WORKTOP_EDGE_PROFILE_CATALOGUE.map((p) => (
              <MenuItem
                key={p.id}
                id={`menu-design-worktop-edge-${p.id}`}
                label={`Edge: ${p.label}`}
                onClick={() =>
                  done(() => {
                    const result = assignEdgeProfileToSelected(p.id);
                    showToast(
                      result.ok
                        ? `Edge profile: ${p.label} (${p.code})`
                        : result.reason,
                    );
                  })
                }
              />
            ))}
            <MenuSeparator />
            {WORKTOP_SPLASH_CATALOGUE.filter((p) => p.id !== "none").map(
              (p) => (
                <MenuItem
                  key={p.id}
                  id={`menu-design-worktop-splash-${p.id}`}
                  label={`Splash: ${p.label}`}
                  onClick={() =>
                    done(() => {
                      const result = assignSplashPresetToSelected(p.id);
                      showToast(
                        result.ok
                          ? `Splash: ${p.label}${
                              result.tileBandId ? " + tile" : ""
                            }`
                          : result.reason,
                      );
                    })
                  }
                />
              ),
            )}
            <MenuItem
              id="menu-design-worktop-splash-clear"
              label="Clear splash / upstand"
              onClick={() =>
                done(() => {
                  const result = assignSplashPresetToSelected("none");
                  showToast(
                    result.ok
                      ? "Splash / upstand cleared"
                      : result.reason,
                  );
                })
              }
            />
          </>
        }
      />
      <MenuItem
        id="menu-design-worktop-cutout-library"
        label="Worktop cut-out library…"
        icon={<Icon>□</Icon>}
        submenu={
          <>
            <MenuItem
              id="menu-design-worktop-cutout-honesty"
              label={WORKTOP_CUTOUT_HONESTY}
              disabled
            />
            <MenuSeparator />
            {WORKTOP_CUTOUT_CATALOGUE.map((p) => (
              <MenuItem
                key={p.id}
                id={`menu-design-worktop-cutout-${p.id}`}
                label={`${p.label} (${p.widthMm}×${p.depthMm})`}
                onClick={() =>
                  done(() => {
                    const result = addWorktopCutoutFromPreset(p.id);
                    showToast(
                      result.ok
                        ? `Added ${p.label} cut-out (${p.code})`
                        : result.reason,
                    );
                  })
                }
              />
            ))}
          </>
        }
      />
      <MenuItem
        id="menu-design-export"
        label="Export"
        icon={<Icon>⇧</Icon>}
        submenu={
          <>
            <MenuItem
              id="menu-export-png"
              label="Plan PNG"
              onClick={() =>
                done(() => {
                  void exportPlanPng().then((ok) => {
                    usePerspectiveStore
                      .getState()
                      .showToast(
                        ok ? "Exported plan PNG" : "Plan PNG capture failed",
                      );
                  });
                })
              }
            />
            <MenuItem
              id="menu-export-json"
              label="Scene JSON"
              onClick={() => done(() => exportSceneJson())}
            />
            <MenuItem
              id="menu-export-room-json"
              label="Room JSON (walls/openings lite)"
              onClick={() =>
                done(() => {
                  const name = exportRoomJson();
                  toast(`Downloaded ${name}`);
                })
              }
            />
            <MenuItem
              id="menu-export-bom-csv"
              label="BOM CSV"
              onClick={() => done(() => exportBomCsv())}
            />
            <MenuItem
              id="menu-export-hardware-csv"
              label="Hardware fittings CSV"
              onClick={() =>
                done(() => {
                  const name = exportHardwareFittingsCsv();
                  toast(`Downloaded ${name}`);
                })
              }
            />
            <MenuItem
              id="menu-export-hardware-sheet"
              label="Hardware fittings sheet"
              onClick={() =>
                done(() => {
                  const name = exportHardwareFittingsSheet();
                  toast(`Downloaded ${name}`);
                })
              }
            />
            <MenuItem
              id="menu-print-hardware"
              label="Print hardware fittings…"
              onClick={() => done(() => printHardwareFittingsSheet())}
            />
            <MenuItem
              id="menu-export-install-csv"
              label="Install list CSV"
              onClick={() =>
                done(() => {
                  exportInstallCsv();
                  usePerspectiveStore
                    .getState()
                    .showToast("Install list CSV downloaded");
                })
              }
            />
            <MenuItem
              id="menu-export-load-csv"
              label="Load calc CSV"
              onClick={() =>
                done(() => {
                  const name = exportLoadCalcCsv();
                  toast(`${name} · ${loadCalcToastMessage(buildLoadCalc())}`);
                })
              }
            />
            <MenuItem
              id="menu-export-load-html"
              label="Load calc HTML"
              onClick={() =>
                done(() => {
                  const name = exportLoadCalcSheet();
                  toast(`${name} — heuristic local`);
                })
              }
            />
            <MenuItem
              id="menu-export-fitting-csv"
              label="Fitting-plan CSV"
              onClick={() =>
                done(() => {
                  exportFittingPlanCsv();
                  usePerspectiveStore
                    .getState()
                    .showToast("Fitting-plan CSV downloaded");
                })
              }
            />
            <MenuItem
              id="menu-export-fitting-html"
              label="Fitting-plan HTML"
              onClick={() =>
                done(() => {
                  const name = exportFittingPlanSheet();
                  toast(`Downloaded ${name}`);
                })
              }
            />
            <MenuItem
              id="menu-print-fitting"
              label="Print fitting-plan…"
              onClick={() =>
                done(() => {
                  printFittingPlanSheet();
                })
              }
            />
            <MenuSeparator />
            <MenuItem
              id="menu-export-dxf"
              label={
                isFeatureEnabled("dxf")
                  ? "DXF (plan R12)"
                  : "DXF (plan R12) (flag off)"
              }
              onClick={() =>
                done(() =>
                  gated("dxf", () => {
                    exportPlanDxf();
                    usePerspectiveStore
                      .getState()
                      .showToast("Plan DXF downloaded");
                  }),
                )
              }
            />
            <MenuItem
              id="menu-export-cnc"
              label={
                isFeatureEnabled("cnc")
                  ? "CNC cut list CSV"
                  : "CNC cut list CSV (flag off)"
              }
              onClick={() =>
                done(() =>
                  gated("cnc", () => {
                    exportCncCsv();
                    toast("CNC cut list CSV downloaded");
                  }),
                )
              }
            />
            <MenuItem
              id="menu-export-cnc-nest"
              label={
                isFeatureEnabled("cnc")
                  ? "CNC nest preview…"
                  : "CNC nest preview… (flag off)"
              }
              onClick={() =>
                done(() =>
                  gated("cnc", () => {
                    openCncNestDialog();
                  }),
                )
              }
            />
            <MenuSeparator />
            <MenuItem
              id="menu-export-glb"
              label={
                isFeatureEnabled("gltfExport")
                  ? "glTF binary (.glb)"
                  : "glTF binary (.glb) (flag off)"
              }
              onClick={() =>
                done(() =>
                  gated("gltfExport", () => {
                    try {
                      const { fileName, triangles } = exportSceneGltf("glb");
                      toast(`Exported ${fileName} (${triangles} tris)`);
                    } catch (e) {
                      toast(
                        e instanceof Error ? e.message : "glTF export failed",
                      );
                    }
                  }),
                )
              }
            />
            <MenuItem
              id="menu-export-gltf"
              label={
                isFeatureEnabled("gltfExport")
                  ? "glTF JSON (.gltf)"
                  : "glTF JSON (.gltf) (flag off)"
              }
              onClick={() =>
                done(() =>
                  gated("gltfExport", () => {
                    try {
                      const { fileName, triangles } = exportSceneGltf("gltf");
                      toast(`Exported ${fileName} (${triangles} tris)`);
                    } catch (e) {
                      toast(
                        e instanceof Error ? e.message : "glTF export failed",
                      );
                    }
                  }),
                )
              }
            />
            <MenuItem
              id="menu-export-ifc"
              label={
                isFeatureEnabled("ifc")
                  ? "IFC lite (.ifc)…"
                  : "IFC lite (.ifc)… (flag off)"
              }
              onClick={() =>
                done(() =>
                  gated("ifc", () => {
                    try {
                      const summary = exportSceneIfcWithOriginPrompt();
                      if (!summary) return;
                      toast(
                        `Exported ${summary.fileName} · ${summary.walls}W/${summary.doors}D/${summary.windows}Win/${summary.furnishings} furn · ${summary.wallOrigin} · lite only`,
                      );
                    } catch (e) {
                      toast(
                        e instanceof Error ? e.message : "IFC export failed",
                      );
                    }
                  }),
                )
              }
            />
            <MenuItem
              id="menu-export-skp-stub"
              label="SketchUp (.skp) — stub"
              disabled
              onClick={() => undefined}
            />
            <MenuItem
              id="menu-export-dwg-stub"
              label="DWG — stub"
              disabled
              onClick={() => undefined}
            />
            <MenuSeparator />
            <MenuItem
              id="menu-export-print-sheets"
              label="Print batch pack (plan + elev + quote)…"
              onClick={() =>
                done(() => {
                  printSheets(scene, getOfferPricingState());
                  toast("Print batch opened (browser print / HTML)");
                })
              }
            />
            <MenuItem
              id="menu-export-print-html"
              label="Download print sheets HTML"
              onClick={() =>
                done(() => {
                  const name = exportPrintSheets(
                    scene,
                    getOfferPricingState(),
                  );
                  toast(`Downloaded ${name}`);
                })
              }
            />
            <MenuItem
              id="menu-export-worktop-plan"
              label="Worktop manufacturing sheet"
              submenu={
                <>
                  <MenuItem
                    id="menu-export-worktop-mfg-honesty"
                    label={WORKTOP_MANUFACTURING_HONESTY}
                    disabled
                    onClick={() => undefined}
                  />
                  <MenuSeparator />
                  <MenuItem
                    id="menu-export-worktop-mfg-print"
                    label="Print manufacturing sheet…"
                    onClick={() =>
                      done(() => {
                        printWorktopManufacturingSheet(scene);
                        toast("Worktop manufacturing sheet opened (browser print)");
                      })
                    }
                  />
                  <MenuItem
                    id="menu-export-worktop-mfg-download"
                    label="Download manufacturing HTML…"
                    onClick={() =>
                      done(() => {
                        const name = exportWorktopManufacturingSheet(scene);
                        toast(`Downloaded ${name}`);
                      })
                    }
                  />
                  <MenuItem
                    id="menu-export-worktop-plan-download"
                    label="Download worktop plan sheet…"
                    onClick={() =>
                      done(() => {
                        const name = exportWorktopPlanSheet(scene);
                        toast(`Downloaded ${name}`);
                      })
                    }
                  />
                </>
              }
            />
            <MenuItem
              id="menu-export-covering-plan"
              label="Download covering plan sheet…"
              onClick={() =>
                done(() => {
                  const name = exportCoveringPlanSheet(scene);
                  toast(`Downloaded ${name}`);
                })
              }
            />
            <MenuSeparator />
            <MenuItem
              id="menu-export-all-tech-pack"
              label="Export all tech pack"
              submenu={
                <>
                  <MenuItem
                    id="menu-export-all-tech-pack-print"
                    label="Print sequenced pack…"
                    onClick={() =>
                      done(() => {
                        printAllTechPack(scene, getOfferPricingState());
                        toast(
                          "Tech pack print opened (furniture→install→worktop→covering→fitting→quote→hardware)",
                        );
                      })
                    }
                  />
                  <MenuItem
                    id="menu-export-all-tech-pack-download"
                    label="Download multi-file HTML…"
                    onClick={() =>
                      done(() => {
                        void exportAllTechPack(
                          scene,
                          getOfferPricingState(),
                        ).then((names) => {
                          toast(
                            `Downloaded ${names.length} tech pack files · ${TECH_PACK_HONESTY}`,
                          );
                        });
                      })
                    }
                  />
                </>
              }
            />
            <MenuItem
              id="menu-export-tech-sheets"
              label="Tech sheet templates"
              submenu={
                <>
                  {TECH_SHEET_TEMPLATE_IDS.map((id) => (
                    <MenuItem
                      key={id}
                      id={`menu-export-tech-${id}`}
                      label={`Print ${TECH_SHEET_TEMPLATE_LABELS[id]}…`}
                      onClick={() =>
                        done(() => {
                          printTechSheet(id as TechSheetTemplateId, scene);
                          toast(`${TECH_SHEET_TEMPLATE_LABELS[id]} opened`);
                        })
                      }
                    />
                  ))}
                  <MenuSeparator />
                  {TECH_SHEET_TEMPLATE_IDS.map((id) => (
                    <MenuItem
                      key={`dl-${id}`}
                      id={`menu-export-tech-dl-${id}`}
                      label={`Download ${TECH_SHEET_TEMPLATE_LABELS[id]} HTML`}
                      onClick={() =>
                        done(() => {
                          const name = exportTechSheet(
                            id as TechSheetTemplateId,
                            scene,
                          );
                          toast(`Downloaded ${name}`);
                        })
                      }
                    />
                  ))}
                </>
              }
            />
          </>
        }
      />
      <MenuItem
        id="menu-design-layer-presets"
        label="Layer presets"
        icon={<Icon>👁</Icon>}
        submenu={
          <>
            {BUILTIN_LAYER_PRESETS.map((p) => (
              <MenuItem
                key={p.id}
                id={`menu-design-preset-${p.id}`}
                label={LAYER_PRESET_LABELS[p.id as BuiltinLayerPresetId] ?? p.name}
                checked={scene.activeLayerPresetId === p.id}
                onClick={() =>
                  done(() => {
                    applyLayerPreset(p.id);
                    toast(`Layer preset: ${p.name}`);
                  })
                }
              />
            ))}
            {listLayerPresets(scene.customLayerPresets)
              .filter((p) => p.custom)
              .map((p) => (
                <MenuItem
                  key={p.id}
                  id={`menu-design-preset-custom-${p.id}`}
                  label={p.name}
                  checked={scene.activeLayerPresetId === p.id}
                  onClick={() =>
                    done(() => {
                      applyLayerPreset(p.id);
                      toast(`Layer preset: ${p.name}`);
                    })
                  }
                />
              ))}
            <MenuSeparator />
            <MenuItem
              id="menu-design-preset-save"
              label="Save current layers as preset…"
              onClick={() =>
                done(() => {
                  const name = window.prompt(
                    "Preset name",
                    "My layers",
                  );
                  if (!name?.trim()) return;
                  saveCurrentLayersAsPreset(name.trim());
                  toast(`Saved layer preset “${name.trim()}” (.scproj)`);
                })
              }
            />
            <MenuItem
              id="menu-design-layer-presets-honesty"
              label={LAYER_PRESET_HONESTY}
              disabled
              onClick={() => undefined}
            />
          </>
        }
      />
      <MenuItem
        id="menu-design-space-bookmarks"
        label="Space bookmarks"
        icon={<Icon>⌖</Icon>}
        submenu={
          <>
            {listSpaceBookmarks().length === 0 ? (
              <MenuItem
                id="menu-design-space-bookmark-empty"
                label="No bookmarks yet"
                disabled
                onClick={() => undefined}
              />
            ) : (
              listSpaceBookmarks().map((bm) => (
                <MenuItem
                  key={bm.id}
                  id={`menu-design-space-bookmark-${bm.id}`}
                  label={bm.name}
                  onClick={() =>
                    done(() => {
                      if (applySpaceBookmark(bm.id)) {
                        toast(`Space bookmark: ${bm.name}`);
                      } else {
                        toast(`Could not apply “${bm.name}”`);
                      }
                    })
                  }
                />
              ))
            )}
            <MenuSeparator />
            <MenuItem
              id="menu-design-space-bookmark-save"
              label="Save space + viewpoint…"
              onClick={() =>
                done(() => {
                  const id = saveSpaceBookmark();
                  if (!id) return;
                  const saved = listSpaceBookmarks().find((b) => b.id === id);
                  toast(
                    `Saved space bookmark “${saved?.name ?? "bookmark"}”`,
                  );
                })
              }
            />
            {listSpaceBookmarks().length > 0 ? (
              <MenuItem
                id="menu-design-space-bookmark-delete"
                label="Delete bookmark…"
                onClick={() =>
                  done(() => {
                    const list = listSpaceBookmarks();
                    const pick = window.prompt(
                      `Delete which bookmark?\n${list
                        .map((b, i) => `${i + 1}. ${b.name}`)
                        .join("\n")}`,
                      "1",
                    );
                    if (pick == null) return;
                    const idx = Number(pick) - 1;
                    const bm = list[idx];
                    if (!bm) return;
                    if (!window.confirm(`Delete “${bm.name}”?`)) return;
                    deleteSpaceBookmark(bm.id);
                    toast(`Deleted “${bm.name}”`);
                  })
                }
              />
            ) : null}
            <MenuItem
              id="menu-design-space-bookmarks-honesty"
              label={SPACE_BOOKMARK_HONESTY}
              disabled
              onClick={() => undefined}
            />
          </>
        }
      />
      <MenuSeparator />
      <MenuItem
        id="menu-design-section-cut"
        label="Place section cut…"
        icon={<Icon>✂</Icon>}
        onClick={() =>
          done(() => {
            setViewFocus("plan");
            setMode("draw-section");
          })
        }
      />
      <MenuItem
        id="menu-design-section-view"
        label="Sectional view"
        icon={<Icon>◫</Icon>}
        disabled={(scene.sectionPlanes ?? []).length === 0}
        onClick={() => done(() => setViewFocus("section"))}
      />
      <MenuItem
        id="menu-design-pos-numbers"
        label="Object position numbers"
        icon={<Icon>#</Icon>}
        checked={posVisible}
        onClick={() => done(() => togglePositionNumbersVisible())}
      />
      <MenuItem
        id="menu-design-renumber"
        label="Renumber articles"
        icon={<Icon>№</Icon>}
        onClick={() =>
          done(() => {
            const n = renumberPositionNumbers();
            toast(`Renumbered ${n} articles`);
          })
        }
      />
      <MenuItem
        id="menu-design-bulk-replace"
        label="Bulk article replace…"
        icon={<Icon>⇄</Icon>}
        onClick={() =>
          done(() => {
            openBulkArticleReplaceDialog();
          })
        }
      />
      <MenuItem
        id="menu-design-array-along-wall"
        label="Array along wall…"
        icon={<Icon>⫸</Icon>}
        onClick={() => done(() => openArrayAlongWallDialog())}
      />
      <MenuItem
        id="menu-design-align-wall-face"
        label="Align cabinets — flush back to wall"
        icon={<Icon>⊏</Icon>}
        onClick={() =>
          done(() => {
            const { moved, reason } = alignSelectedCabinetsToWallFace();
            toast(
              moved > 0
                ? `Flushed ${moved} cabinet${moved === 1 ? "" : "s"} to wall`
                : (reason ?? "Select cabinet(s) near a wall"),
            );
          })
        }
      />
      <MenuItem
        id="menu-design-wall-face-rotate"
        label={
          getWallFaceAlignRotate()
            ? "Face wall when flushing — on ✓"
            : "Face wall when flushing — off"
        }
        icon={<Icon>↻</Icon>}
        onClick={() =>
          done(() => {
            const on = toggleWallFaceAlignRotate();
            toast(
              on
                ? "Face wall when flushing: on"
                : "Face wall when flushing: off (translate only)",
            );
          })
        }
      />
      <MenuItem
        id="menu-design-align-face-and-flush"
        label="Align + face wall — rotate then flush"
        icon={<Icon>⊏↻</Icon>}
        onClick={() =>
          done(() => {
            const { moved, reason } =
              alignSelectedCabinetsFaceAndFlushToWall();
            toast(
              moved > 0
                ? `Faced + flushed ${moved} cabinet${moved === 1 ? "" : "s"}`
                : (reason ?? "Select cabinet(s) near a wall"),
            );
          })
        }
      />
      <MenuItem
        id="menu-design-check"
        label="Check design…"
        icon={<Icon>✓</Icon>}
        onClick={() =>
          done(() => {
            setViewFocus("plan");
            const r = runDesignCheck({ includeIgnoredClashes: true });
            toast(designCheckToastMessage(r));
          })
        }
      />
      <MenuItem
        id="menu-design-clash"
        label="Check clashes…"
        icon={<Icon>⚠</Icon>}
        onClick={() =>
          done(() => {
            setViewFocus("plan");
            const r = runClashDetection({ includeIgnored: true });
            window.dispatchEvent(new CustomEvent("studiocad:open-clash"));
            toast(
              r.active.length
                ? clashToastMessage(r.active)
                : "No footprint clashes",
            );
          })
        }
      />
      <MenuItem
        id="menu-design-whiteboard"
        label="Whiteboard (local)"
        icon={<Icon>✎</Icon>}
        submenu={
          <>
            <MenuItem
              id="menu-wb-pen"
              label="Pen / freehand…"
              onClick={() =>
                done(() => {
                  setViewFocus("plan");
                  setMode("annotate-pen");
                  toast("Pen — local overlay (not Flex Cloud collab)");
                })
              }
            />
            <MenuItem
              id="menu-wb-arrow"
              label="Arrow…"
              onClick={() =>
                done(() => {
                  setViewFocus("plan");
                  setMode("annotate-arrow");
                })
              }
            />
            <MenuItem
              id="menu-wb-text"
              label="Text note…"
              onClick={() =>
                done(() => {
                  setMode("annotate-text");
                })
              }
            />
            <MenuItem
              id="menu-wb-callout"
              label="Callout…"
              onClick={() =>
                done(() => {
                  setViewFocus("plan");
                  setMode("annotate-callout");
                })
              }
            />
            <MenuItem
              id="menu-wb-measure"
              label="Measure (mm)…"
              onClick={() =>
                done(() => {
                  setMode("measure");
                  toast("Measure — two clicks → mm label");
                })
              }
            />
            <MenuSeparator />
            <MenuItem
              id="menu-wb-toggle-layer"
              label="Show annotations layer"
              checked={scene.layers.annotations !== false}
              onClick={() => done(() => toggleAnnotationsLayer())}
            />
            <MenuItem
              id="menu-wb-clear"
              label="Clear all whiteboard marks…"
              disabled={(scene.annotations ?? []).length === 0}
              onClick={() =>
                done(() => {
                  if (
                    !window.confirm(
                      `Clear ${(scene.annotations ?? []).length} whiteboard mark(s)?`,
                    )
                  ) {
                    return;
                  }
                  const n = clearAnnotations();
                  toast(`Cleared ${n} mark${n === 1 ? "" : "s"}`);
                })
              }
            />
            <MenuSeparator />
            <MenuItem
              id="menu-wb-honesty"
              label="Local overlay only — not Flex Cloud"
              disabled
            />
          </>
        }
      />
      <MenuSeparator />
      <MenuItem
        id="menu-design-dashboard"
        label="Dashboard…"
        icon={<Icon>▥</Icon>}
        onClick={() => done(() => openShellModule("dashboard"))}
      />
      <MenuItem
        id="menu-design-quotation"
        label="Open quotation"
        shortcut="F8"
        onClick={() => done(() => goToWorkflowStage("quote"))}
      />
      <MenuItem
        id="menu-design-offer"
        label="Offer…"
        icon={<Icon>€</Icon>}
        onClick={() => done(() => openShellModule("offer"))}
      />
      <MenuItem
        id="menu-design-ordering"
        label="Ordering…"
        icon={<Icon>▣</Icon>}
        onClick={() => done(() => openShellModule("ordering"))}
      />
      <MenuItem
        id="menu-design-project-board"
        label="Project board…"
        icon={<Icon>▦</Icon>}
        onClick={() =>
          done(() => {
            openCrmTab("board");
            toast("Local Kanban only — not Flex Cloud");
          })
        }
      />
      <MenuItem
        id="menu-design-trash"
        label="Local trash…"
        icon={<Icon>🗑</Icon>}
        onClick={() =>
          done(() => {
            openCrmTab("trash");
            toast("Local recycle bin — not Flex Cloud");
          })
        }
      />
      <MenuItem
        id="menu-design-project-notes"
        label="Project notes…"
        icon={<Icon>📝</Icon>}
        onClick={() =>
          done(() => {
            openCrmTab("notes");
            toast(
              "Local design changelog — saved with .scproj; not Flex Cloud audit",
            );
          })
        }
      />
      <MenuItem
        id="menu-design-attachments"
        label="Project attachments…"
        icon={<Icon>📎</Icon>}
        onClick={() =>
          done(() => {
            openCrmTab("contacts");
            toast("Attachments are local-only (IndexedDB) — not Flex Cloud");
          })
        }
      />
      <MenuItem
        id="menu-design-email-share"
        label="Email draft / share files…"
        icon={<Icon>✉</Icon>}
        onClick={() =>
          done(() => {
            openCrmTab("contacts");
            window.setTimeout(() => {
              document
                .getElementById("crm-project-att-email-share")
                ?.scrollIntoView({ behavior: "smooth", block: "nearest" });
            }, 80);
            toast(
              "Local mailto + multi-download — not Flex Cloud email; attach manually",
            );
          })
        }
      />
      <MenuItem
        id="menu-design-survey"
        label="Room Survey / laser entry…"
        icon={<Icon>📷</Icon>}
        onClick={() =>
          done(() => {
            openShellModule("survey");
            toast("Survey: typed mm entry only — no Bluetooth laser");
          })
        }
      />
      <MenuSeparator />
      <MenuItem
        id="menu-design-catalog-import"
        label="Load catalog JSON…"
        icon={<Icon>⇩</Icon>}
        onClick={() => {
          void initCatalogAccess().then(() => {
            catalogImportRef.current?.click();
          });
        }}
      />
      <MenuItem
        id="menu-design-catalog-export"
        label="Export catalog JSON…"
        icon={<Icon>⇧</Icon>}
        onClick={() =>
          done(() => {
            void initCatalogAccess().then((pa) => {
              if (!pa) {
                showToast("Catalog not ready");
                return;
              }
              exportCatalogJsonFromAccess();
              showToast("Catalog JSON downloaded");
            });
          })
        }
      />
      <MenuItem
        id="menu-design-catalog-reset"
        label="Reset catalog to RE seed"
        icon={<Icon>↻</Icon>}
        onClick={() =>
          done(() => {
            void initCatalogAccess().then(() => {
              const result = resetCatalogToReSeed();
              showToast(
                result.ok
                  ? `Catalog reset · ${result.articleCount} articles`
                  : result.error,
              );
            });
          })
        }
      />
      <input
        ref={catalogImportRef}
        id="menu-design-catalog-import-file"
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
      <MenuItem
        id="menu-design-reload-demo"
        label="Reload demo kitchen"
        icon={<Icon>↻</Icon>}
        onClick={() => done(() => resetDemoKitchen())}
      />
      {projectStatus.lastMessage ? (
        <div className="cad-menu-hint" role="status">
          {projectStatus.lastMessage}
        </div>
      ) : null}
      {projectStatus.lastError ? (
        <div className="cad-menu-hint is-error" role="alert">
          {projectStatus.lastError}
        </div>
      ) : null}
    </MenuPanel>
  );
}
