import { useRef } from "react";
import { MenuItem, MenuPanel, MenuSeparator } from "./CadMenuPrimitives.js";
import {
  exportFittingPlanCsv,
  exportFittingPlanSheet,
  exportInstallCsv,
  exportRoomJson,
  printFittingPlanSheet,
} from "./exportCad.js";
import { useEditStore } from "./editStore.js";
import { openFalseWallDialog } from "./FalseWallDialog.js";
import {
  CATALOG_FINISHES,
  decorCatalogueArticles,
} from "./catalogBrowserData.js";
import { isCoveringKind } from "./covering.js";
import {
  BUILTIN_LAYER_PRESETS,
  LAYER_PRESET_LABELS,
  listLayerPresets,
  type BuiltinLayerPresetId,
} from "./layerPresets.js";
import {
  addCeilingBeamAt,
  addCeilingLightAt,
  addDoorOnSelectedWall,
  addFloorBeamAt,
  addFloorHatchAt,
  addHandleLeds,
  addNicheOnSelectedWall,
  addPlinthLights,
  addSoffitAt,
  addSpotLightAt,
  addUnderCabinetLights,
  addUnderShelfLights,
  addVitrineLights,
  addWallEndFillerForSelection,
  addWallFeatureOnSelectedWall,
  addWallSkirtingOnAllWalls,
  addWallSkirtingOnSelectedWall,
  addWindowOnSelectedWall,
  alignSelectedCabinetsFlushFront,
  alignSelectedCabinetsToWallFace,
  alignSelectedCabinetsFaceAndFlushToWall,
  alignSelectedIslandRun,
  getWallFaceAlignRotate,
  toggleWallFaceAlignRotate,
  applyLayerPreset,
  autoAddKitchenLighting,
  autoFillIslandRunGaps,
  autoFillRunGaps,
  addWorktopOnIslandSelection,
  assignEdgeProfileToSelected,
  assignFinishToSelected,
  assignSplashPresetToSelected,
  autoCreateTileBandsAboveWorktops,
  convertSelectedToFalseWall,
  deleteSelectedWall,
  distributeSelectedCabinetsEqualGaps,
  distributeSelectedIslandRun,
  editSelectedWallLength,
  editSlopingCeilingDialog,
  joinSelectedWalls,
  splitSelectedWall,
  getSlopingCeiling,
  importRoomJsonFile,
  insertFillerBetweenSelection,
  resolveOpeningTargetWall,
  saveCurrentLayersAsPreset,
  setCeilingPitchMode,
  setRoomHeightMm,
  setRoomName,
  setSelectedVeneer,
  setSnapEnabled,
  setSnapMm,
  clearFittingPlanDims,
  generateFittingPlanLite,
  toggleLayerVisible,
  addSpace,
  applyRoomTemplate,
  deleteSpace,
  duplicateSpace,
  listRoomTemplates,
  listSpaces,
  renameSpace,
  switchSpace,
  addCorniceForWallCabinets,
  addLightPelmetsForWallCabinets,
  addPlinthsUnderBaseCabinets,
  addSkirtingsAlongBaseRuns,
  autoGenerateCoveringRuns,
  applyGlobalPlinthHeightInScene,
  deepenThinPlinthsInScene,
  deepenThinSkirtingsInScene,
  getProjectPlinthHeightMm,
  getShopPlinthHeightMm,
  setProjectPlinthHeightMm,
  setShopPlinthHeightMm,
  syncSkirtingWithPlinthHeightsInScene,
  useCadScene,
} from "./sceneStore.js";
import { useGlobalSettingsStore } from "./globalSettingsStore.js";
import {
  INSTALL_KIND_LABELS,
  PLAN_LAYER_LABELS,
  type InstallSymbolKind,
  type PlanLayerId,
} from "./sceneTypes.js";
import { pitchRiseRunLabel } from "./slopingCeiling.js";
import { usePerspectiveStore } from "./perspectiveStore.js";
import { useShellModulesStore } from "./shellModulesStore.js";

function Icon({ children }: { children: string }) {
  return <span className="cad-menu-glyph">{children}</span>;
}

const LAYER_ORDER: PlanLayerId[] = [
  "walls",
  "cabinets",
  "appliances",
  "doors",
  "swings",
  "clearances",
  "islands",
  "hoods",
  "worktops",
  "coverings",
  "lights",
  "tiles",
  "wallFeatures",
  "install",
  "floorCeiling",
  "ceilingZones",
  "sections",
  "positionNumbers",
  "dimensions",
  "annotations",
];

const INSTALL_KINDS: InstallSymbolKind[] = [
  "socket",
  "switch",
  "water",
  "drain",
  "gas",
  "floorDrain",
  "floorSupply",
  "extract",
  "ceilingOutlet",
  "ceilingVent",
];

/** Prefer 50 / 100 for wall drawing; keep other presets for finer work. */
const SNAP_PRESETS = [50, 100, 10, 25, 250] as const;

/**
 * Room menu: wall drawing/edit + room properties, layers, snap.
 */
export function RoomMenu({ onClose }: { onClose: () => void }) {
  const scene = useCadScene();
  const mode = useEditStore((s) => s.mode);
  const setMode = useEditStore((s) => s.setMode);
  const setViewFocus = useEditStore((s) => s.setViewFocus);
  const beginPlaceInstall = useEditStore((s) => s.beginPlaceInstall);
  const beginPlaceReferencePoint = useEditStore((s) => s.beginPlaceReferencePoint);
  const beginPlaceRoomObject = useEditStore((s) => s.beginPlaceRoomObject);
  const beginDrawPipe = useEditStore((s) => s.beginDrawPipe);
  const pipeMedia = useEditStore((s) => s.pipeMedia);
  const pipeRoute = useEditStore((s) => s.pipeRoute);
  const setPipeMedia = useEditStore((s) => s.setPipeMedia);
  const setPipeRoute = useEditStore((s) => s.setPipeRoute);
  const installPlaceKind = useEditStore((s) => s.installPlaceKind);
  const gridVisible = useGlobalSettingsStore((s) => s.gridVisible);
  const setGridVisible = useGlobalSettingsStore((s) => s.setGridVisible);
  const sloping = scene.slopingCeiling ?? getSlopingCeiling();
  const roomImportRef = useRef<HTMLInputElement>(null);

  const hasWall =
    scene.walls.some((w) => w.id === scene.selectedId) ||
    Boolean(
      scene.activeWallId &&
        scene.walls.some((w) => w.id === scene.activeWallId),
    );
  const canPlaceOpening = Boolean(resolveOpeningTargetWall());
  const selectedObj = scene.selectedId
    ? scene.objects.find((o) => o.id === scene.selectedId)
    : undefined;
  const canAssignFinish = Boolean(
    selectedObj &&
      (isCoveringKind(selectedObj.kind) ||
        selectedObj.kind === "cabinet" ||
        selectedObj.kind === "island"),
  );
  const canMarkVeneer =
    selectedObj?.kind === "cabinet" || selectedObj?.kind === "island";

  const done = (fn?: () => void) => {
    fn?.();
    onClose();
  };

  const placeOpening = (
    label: string,
    fn: () => string | null,
  ) => {
    done(() => {
      const id = fn();
      usePerspectiveStore
        .getState()
        .showToast(id ? `Added ${label}` : "Select a wall first");
    });
  };

  const startDraw = (next: "draw-wall" | "draw-false-wall" | "draw-room") => {
    setViewFocus("plan");
    setMode(next);
    onClose();
  };

  return (
    <MenuPanel>
      <MenuItem
        id="menu-room-add-wall"
        label="Add wall chain"
        shortcut="W"
        icon={<Icon>─</Icon>}
        checked={mode === "draw-wall"}
        onClick={() => startDraw("draw-wall")}
      />
      <MenuItem
        id="menu-room-add-false-wall"
        label="Add false wall / partition"
        icon={<Icon>║</Icon>}
        checked={mode === "draw-false-wall"}
        onClick={() => startDraw("draw-false-wall")}
      />
      <MenuItem
        id="menu-room-place-false-wall"
        label="Place false wall from host…"
        icon={<Icon>⊟</Icon>}
        disabled={!hasWall}
        onClick={() => done(() => openFalseWallDialog())}
      />
      <MenuItem
        id="menu-room-convert-false-wall"
        label="Convert selection to false wall"
        icon={<Icon>⇢</Icon>}
        disabled={!hasWall}
        onClick={() =>
          done(() => {
            const ok = convertSelectedToFalseWall();
            usePerspectiveStore
              .getState()
              .showToast(
                ok
                  ? "Converted to false wall / partition"
                  : "Select a non-virtual wall first",
              );
          })
        }
      />
      <MenuItem
        id="menu-room-add-rect"
        label="Add rectangular room"
        icon={<Icon>□</Icon>}
        checked={mode === "draw-room"}
        onClick={() => startDraw("draw-room")}
      />
      <MenuItem
        id="menu-room-edit-length"
        label="Edit wall length…"
        icon={<Icon>↔</Icon>}
        disabled={!hasWall}
        onClick={() => done(() => editSelectedWallLength())}
      />
      <MenuItem
        id="menu-room-split-wall"
        label="Split wall…"
        icon={<Icon>✂</Icon>}
        disabled={!hasWall}
        onClick={() =>
          done(() => {
            const id = splitSelectedWall();
            usePerspectiveStore
              .getState()
              .showToast(id ? "Wall split" : "Split cancelled / too short");
          })
        }
      />
      <MenuItem
        id="menu-room-join-walls"
        label="Join walls"
        icon={<Icon>⋈</Icon>}
        disabled={!hasWall}
        onClick={() =>
          done(() => {
            const id = joinSelectedWalls();
            usePerspectiveStore
              .getState()
              .showToast(
                id
                  ? "Walls joined"
                  : "Select two colinear abutting walls (or one with a joinable neighbor)",
              );
          })
        }
      />
      <MenuItem
        id="menu-room-survey-laser"
        label="Survey / laser entry…"
        icon={<Icon>📏</Icon>}
        onClick={() =>
          done(() => {
            useShellModulesStore.getState().open("survey");
            usePerspectiveStore
              .getState()
              .showToast(
                "Survey: typed mm only — no Bluetooth laser hardware",
              );
          })
        }
      />
      <MenuItem
        id="menu-room-delete-wall"
        label="Delete wall"
        icon={<Icon>🗑</Icon>}
        disabled={!hasWall}
        onClick={() => done(() => deleteSelectedWall())}
      />
      <MenuSeparator />
      <MenuItem
        id="menu-room-add-door"
        label="Add door opening"
        icon={<Icon>🚪</Icon>}
        disabled={!canPlaceOpening}
        onClick={() => placeOpening("door", () => addDoorOnSelectedWall(false))}
      />
      <MenuItem
        id="menu-room-add-window"
        label="Add window opening"
        icon={<Icon>▭</Icon>}
        disabled={!canPlaceOpening}
        onClick={() =>
          placeOpening("window", () => addWindowOnSelectedWall(false))
        }
      />
      <MenuItem
        id="menu-room-add-niche"
        label="Add niche / passage…"
        icon={<Icon>⬚</Icon>}
        disabled={!canPlaceOpening}
        onClick={() =>
          placeOpening("niche", () => addNicheOnSelectedWall(true))
        }
      />
      <MenuSeparator />
      <MenuItem
        id="menu-room-templates"
        label="Room templates"
        icon={<Icon>□</Icon>}
        submenu={
          <>
            {listRoomTemplates().map((t) => (
              <MenuItem
                key={t.id}
                id={`menu-room-template-${t.id}`}
                label={t.name}
                onClick={() =>
                  done(() => {
                    const ok = applyRoomTemplate(t.id);
                    usePerspectiveStore
                      .getState()
                      .showToast(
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
              id="menu-room-templates-honesty"
              label="Local starters — not manufacturer library"
              disabled
              onClick={() => undefined}
            />
          </>
        }
      />
      <MenuItem
        id="menu-room-import-json"
        label="Import room JSON…"
        icon={<Icon>⇩</Icon>}
        onClick={() => roomImportRef.current?.click()}
      />
      <MenuItem
        id="menu-room-export-json"
        label="Export room JSON…"
        icon={<Icon>⇧</Icon>}
        onClick={() =>
          done(() => {
            const name = exportRoomJson();
            usePerspectiveStore
              .getState()
              .showToast(`Downloaded ${name} (walls/openings lite)`);
          })
        }
      />
      <input
        ref={roomImportRef}
        id="menu-room-import-json-file"
        type="file"
        accept=".json,application/json"
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (!file) return;
          void (async () => {
            const mode = window.confirm(
              "Import room JSON?\n\n" +
                "OK = replace walls + openings (keep furniture)\n" +
                "Cancel = merge (append)\n\n" +
                "studiocad.room/v1 — not full IFC room import.",
            )
              ? "replace"
              : "merge";
            const result = await importRoomJsonFile(file, mode);
            usePerspectiveStore
              .getState()
              .showToast(
                result.ok
                  ? `Room JSON ${result.result.mode}: ${result.result.walls} walls, ${result.result.openings} openings`
                  : `Room import failed: ${result.error}`,
              );
            onClose();
          })();
        }}
      />
      <MenuSeparator />
      <MenuItem
        id="menu-room-lights"
        label="Lighting"
        icon={<Icon>💡</Icon>}
        submenu={
          <>
            <MenuItem
              id="menu-room-ceiling-light"
              label="Add ceiling light"
              onClick={() =>
                done(() => {
                  addCeilingLightAt();
                  usePerspectiveStore
                    .getState()
                    .showToast("Added ceiling light");
                })
              }
            />
            <MenuItem
              id="menu-room-spot-light"
              label="Add spot light"
              onClick={() =>
                done(() => {
                  addSpotLightAt();
                  usePerspectiveStore.getState().showToast("Added spot light");
                })
              }
            />
            <MenuItem
              id="menu-room-under-cabinet-lights"
              label="Add under-cabinet LEDs"
              onClick={() =>
                done(() => {
                  const { added } = addUnderCabinetLights();
                  usePerspectiveStore
                    .getState()
                    .showToast(
                      added > 0
                        ? `Added ${added} under-cabinet LED${added === 1 ? "" : "s"}`
                        : "No wall cabinets need under-cabinet LEDs",
                    );
                })
              }
            />
            <MenuItem
              id="menu-room-plinth-lights"
              label="Add plinth LEDs"
              onClick={() =>
                done(() => {
                  const { added } = addPlinthLights();
                  usePerspectiveStore
                    .getState()
                    .showToast(
                      added > 0
                        ? `Added ${added} plinth LED${added === 1 ? "" : "s"}`
                        : "No base cabinets need plinth LEDs",
                    );
                })
              }
            />
            <MenuItem
              id="menu-room-handle-leds"
              label="Add handle LEDs"
              onClick={() =>
                done(() => {
                  const { added } = addHandleLeds();
                  usePerspectiveStore
                    .getState()
                    .showToast(
                      added > 0
                        ? `Added ${added} handle LED${added === 1 ? "" : "s"}`
                        : "No integrated-handle cabinets need LEDs",
                    );
                })
              }
            />
            <MenuItem
              id="menu-room-vitrine-lights"
              label="Add vitrine lights"
              onClick={() =>
                done(() => {
                  const { added } = addVitrineLights();
                  usePerspectiveStore
                    .getState()
                    .showToast(
                      added > 0
                        ? `Added ${added} vitrine light${added === 1 ? "" : "s"}`
                        : "No tall cabinets need vitrine lights",
                    );
                })
              }
            />
            <MenuItem
              id="menu-room-under-shelf-lights"
              label="Add under-shelf LEDs"
              onClick={() =>
                done(() => {
                  const { added } = addUnderShelfLights();
                  usePerspectiveStore
                    .getState()
                    .showToast(
                      added > 0
                        ? `Added ${added} under-shelf LED${added === 1 ? "" : "s"}`
                        : "No wall/tall cabinets need under-shelf LEDs",
                    );
                })
              }
            />
            <MenuSeparator />
            <MenuItem
              id="menu-room-auto-lights"
              label="Auto lighting (under-cab + plinth)"
              onClick={() =>
                done(() => {
                  const r = autoAddKitchenLighting();
                  const n = r.underCabinet + r.plinth;
                  usePerspectiveStore
                    .getState()
                    .showToast(
                      n > 0
                        ? `Auto lighting: ${r.underCabinet} under-cab, ${r.plinth} plinth`
                        : "Kitchen lighting already complete",
                    );
                })
              }
            />
          </>
        }
      />
      <MenuItem
        id="menu-room-install"
        label="Install symbols"
        icon={<Icon>⚡</Icon>}
        submenu={
          <>
            {INSTALL_KINDS.map((kind) => (
              <MenuItem
                key={kind}
                id={`menu-room-install-${kind}`}
                label={`Place ${INSTALL_KIND_LABELS[kind].toLowerCase()}`}
                checked={mode === "place-install" && installPlaceKind === kind}
                onClick={() => {
                  beginPlaceInstall(kind);
                  onClose();
                }}
              />
            ))}
            <MenuSeparator />
            <MenuItem
              id="menu-room-draw-pipe"
              label="Draw pipe run"
              checked={mode === "draw-pipe"}
              onClick={() => {
                beginDrawPipe();
                setViewFocus("plan");
                onClose();
              }}
            />
            {(
              [
                ["water", "Water pipes"],
                ["gas", "Gas pipes"],
                ["drain", "Drain pipes"],
              ] as const
            ).map(([media, label]) => (
              <MenuItem
                key={media}
                id={`menu-room-pipe-media-${media}`}
                label={label}
                checked={pipeMedia === media}
                onClick={() => {
                  setPipeMedia(media);
                  beginDrawPipe({ media });
                  setViewFocus("plan");
                  onClose();
                }}
              />
            ))}
            {(
              [
                ["floor", "Route on floor"],
                ["wall", "Route on wall"],
                ["ceiling", "Route on ceiling"],
              ] as const
            ).map(([route, label]) => (
              <MenuItem
                key={route}
                id={`menu-room-pipe-route-${route}`}
                label={label}
                checked={pipeRoute === route}
                onClick={() => {
                  setPipeRoute(route);
                  beginDrawPipe({ route });
                  setViewFocus("plan");
                  onClose();
                }}
              />
            ))}
            <MenuSeparator />
            <MenuItem
              id="menu-room-place-reference"
              label="Place reference point"
              checked={mode === "place-reference-point"}
              onClick={() => {
                beginPlaceReferencePoint();
                setViewFocus("plan");
                onClose();
              }}
            />
            <MenuItem
              id="menu-room-fitting-plan-lite"
              label="Generate fitting-plan lite"
              onClick={() =>
                done(() => {
                  const n = generateFittingPlanLite();
                  usePerspectiveStore
                    .getState()
                    .showToast(
                      n > 0
                        ? `Fitting-plan lite: ${n} dim(s)`
                        : "No install items to dimension",
                    );
                })
              }
            />
            <MenuItem
              id="menu-room-clear-fitting-dims"
              label="Clear fitting dims"
              onClick={() =>
                done(() => {
                  clearFittingPlanDims();
                  usePerspectiveStore
                    .getState()
                    .showToast("Fitting dims cleared");
                })
              }
            />
            <MenuSeparator />
            <MenuItem
              id="menu-room-layer-install-toggle"
              label="Show install layer"
              checked={scene.layers.install !== false}
              onClick={() => toggleLayerVisible("install")}
            />
            <MenuItem
              id="menu-room-export-install-csv"
              label="Export install list CSV"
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
              id="menu-room-export-fitting-csv"
              label="Export fitting-plan CSV"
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
              id="menu-room-export-fitting-html"
              label="Export fitting-plan HTML"
              onClick={() =>
                done(() => {
                  const name = exportFittingPlanSheet();
                  usePerspectiveStore
                    .getState()
                    .showToast(`Downloaded ${name}`);
                })
              }
            />
            <MenuItem
              id="menu-room-print-fitting"
              label="Print fitting-plan…"
              onClick={() =>
                done(() => {
                  printFittingPlanSheet();
                })
              }
            />
          </>
        }
      />
      <MenuSeparator />
      <MenuItem
        id="menu-room-veneer-finish"
        label="Veneer / finish"
        icon={<Icon>▣</Icon>}
        disabled={!canAssignFinish}
        submenu={
          <>
            <MenuItem
              id="menu-room-veneer-flag"
              label={
                selectedObj?.veneer
                  ? "Clear veneer front"
                  : "Mark veneer front"
              }
              disabled={!canMarkVeneer}
              checked={Boolean(selectedObj?.veneer)}
              onClick={() =>
                done(() => {
                  const next = !selectedObj?.veneer;
                  const ok = setSelectedVeneer(next);
                  usePerspectiveStore
                    .getState()
                    .showToast(
                      ok
                        ? next
                          ? "Cabinet front marked as veneered"
                          : "Veneer flag cleared"
                        : "Select a cabinet first",
                    );
                })
              }
            />
            <MenuSeparator />
            {CATALOG_FINISHES.map((f) => (
              <MenuItem
                key={f.id}
                id={`menu-room-finish-${f.id}`}
                label={`${f.id} — ${f.name}`}
                checked={selectedObj?.finishId === f.id}
                onClick={() =>
                  done(() => {
                    const ok = assignFinishToSelected(f.id, {
                      veneer: canMarkVeneer ? true : undefined,
                    });
                    usePerspectiveStore
                      .getState()
                      .showToast(
                        ok
                          ? `Applied finish ${f.id}`
                          : "Could not apply finish",
                      );
                  })
                }
              />
            ))}
          </>
        }
      />
      <MenuSeparator />
      <MenuItem
        id="menu-room-name"
        label="Room name…"
        icon={<Icon>⌂</Icon>}
        onClick={() =>
          done(() => {
            const name = window.prompt("Room name", scene.roomName);
            if (name == null) return;
            setRoomName(name);
          })
        }
      />
      <MenuItem
        id="menu-room-spaces"
        label="Spaces…"
        icon={<Icon>▦</Icon>}
        submenu={
          <>
            {listSpaces().map((sp) => (
              <MenuItem
                key={sp.id}
                id={`menu-room-space-${sp.id}`}
                label={sp.active ? `${sp.name} (active)` : sp.name}
                checked={sp.active}
                onClick={() =>
                  done(() => {
                    if (sp.active) return;
                    if (switchSpace(sp.id)) {
                      usePerspectiveStore
                        .getState()
                        .showToast(`Switched to ${sp.name}`);
                    }
                  })
                }
              />
            ))}
            <MenuSeparator />
            <MenuItem
              id="menu-room-space-add"
              label="Add space…"
              onClick={() =>
                done(() => {
                  const spaces = listSpaces();
                  const name = window.prompt(
                    "New space name",
                    `Room ${spaces.length + 1}`,
                  );
                  if (name == null) return;
                  addSpace(name.trim() || undefined);
                  usePerspectiveStore
                    .getState()
                    .showToast(`Added space “${name.trim() || "Room"}”`);
                })
              }
            />
            <MenuItem
              id="menu-room-space-duplicate"
              label="Duplicate active space"
              onClick={() =>
                done(() => {
                  const active = listSpaces().find((s) => s.active);
                  duplicateSpace(
                    active ? `${active.name} copy` : undefined,
                  );
                  usePerspectiveStore
                    .getState()
                    .showToast("Duplicated space");
                })
              }
            />
            <MenuItem
              id="menu-room-space-rename"
              label="Rename active space…"
              onClick={() =>
                done(() => {
                  const active = listSpaces().find((s) => s.active);
                  if (active) renameSpace(active.id);
                })
              }
            />
            <MenuItem
              id="menu-room-space-delete"
              label="Delete active space…"
              disabled={listSpaces().length <= 1}
              onClick={() =>
                done(() => {
                  const active = listSpaces().find((s) => s.active);
                  if (active) deleteSpace(active.id);
                })
              }
            />
          </>
        }
      />
      <MenuItem
        id="menu-room-height"
        label={`Room height (${scene.roomHeightMm} mm)…`}
        icon={<Icon>↕</Icon>}
        onClick={() =>
          done(() => {
            const raw = window.prompt(
              "Room height (mm)",
              String(scene.roomHeightMm),
            );
            if (raw == null) return;
            const n = Number(raw);
            if (!Number.isFinite(n)) return;
            setRoomHeightMm(n);
          })
        }
      />
      <MenuItem
        id="menu-room-sloping-ceiling"
        label={
          sloping.mode === "flat"
            ? "Sloping ceiling…"
            : `Sloping ceiling (${sloping.mode} ${pitchRiseRunLabel(sloping)})…`
        }
        icon={<Icon>⟋</Icon>}
        submenu={
          <>
            <MenuItem
              id="menu-room-ceiling-flat"
              label="Flat ceiling"
              checked={sloping.mode === "flat"}
              onClick={() =>
                done(() => {
                  setCeilingPitchMode("flat");
                  usePerspectiveStore
                    .getState()
                    .showToast("Ceiling set to flat");
                })
              }
            />
            <MenuItem
              id="menu-room-ceiling-single"
              label="Single pitch…"
              checked={sloping.mode === "single"}
              onClick={() =>
                done(() => {
                  setCeilingPitchMode("single");
                  const ok = editSlopingCeilingDialog();
                  usePerspectiveStore
                    .getState()
                    .showToast(
                      ok ? "Single-pitch ceiling updated" : "Cancelled",
                    );
                })
              }
            />
            <MenuItem
              id="menu-room-ceiling-dual"
              label="Dual pitch…"
              checked={sloping.mode === "dual"}
              onClick={() =>
                done(() => {
                  setCeilingPitchMode("dual");
                  const ok = editSlopingCeilingDialog();
                  usePerspectiveStore
                    .getState()
                    .showToast(
                      ok ? "Dual-pitch ceiling updated" : "Cancelled",
                    );
                })
              }
            />
            <MenuSeparator />
            <MenuItem
              id="menu-room-ceiling-edit"
              label="Edit pitch (angle / rise·run)…"
              onClick={() =>
                done(() => {
                  const ok = editSlopingCeilingDialog();
                  usePerspectiveStore
                    .getState()
                    .showToast(ok ? "Ceiling pitch updated" : "Cancelled");
                })
              }
            />
            <MenuItem
              id="menu-room-ceiling-zone"
              label="Draw ceiling height zone…"
              onClick={() =>
                done(() => {
                  useEditStore.getState().beginDrawCeilingZone();
                  useEditStore.getState().setViewFocus("plan");
                  usePerspectiveStore
                    .getState()
                    .showToast(
                      "Click two corners for a flat ceiling height zone",
                    );
                })
              }
            />
          </>
        }
      />
      <MenuItem
        id="menu-room-floor-ceiling-objects"
        label="Floor / ceiling objects"
        icon={<Icon>▭</Icon>}
        submenu={
          <>
            <MenuItem
              id="menu-room-floor-beam"
              label="Place floor beam"
              onClick={() => {
                beginPlaceRoomObject({ surface: "floor", subtype: "beam" });
                setViewFocus("plan");
                onClose();
              }}
            />
            <MenuItem
              id="menu-room-ceiling-beam"
              label="Place ceiling beam"
              onClick={() => {
                beginPlaceRoomObject({ surface: "ceiling", subtype: "beam" });
                setViewFocus("plan");
                onClose();
              }}
            />
            <MenuItem
              id="menu-room-soffit"
              label="Place soffit"
              onClick={() => {
                beginPlaceRoomObject({
                  surface: "ceiling",
                  subtype: "soffit",
                });
                setViewFocus("plan");
                onClose();
              }}
            />
            <MenuItem
              id="menu-room-floor-hatch"
              label="Place floor hatch"
              onClick={() => {
                beginPlaceRoomObject({ surface: "floor", subtype: "hatch" });
                setViewFocus("plan");
                onClose();
              }}
            />
            <MenuSeparator />
            <MenuItem
              id="menu-room-add-floor-beam-center"
              label="Add floor beam (room center)"
              onClick={() =>
                done(() => {
                  addFloorBeamAt();
                  usePerspectiveStore
                    .getState()
                    .showToast("Added floor beam");
                })
              }
            />
            <MenuItem
              id="menu-room-add-ceiling-beam-center"
              label="Add ceiling beam (room center)"
              onClick={() =>
                done(() => {
                  addCeilingBeamAt();
                  usePerspectiveStore
                    .getState()
                    .showToast("Added ceiling beam");
                })
              }
            />
            <MenuItem
              id="menu-room-add-soffit-center"
              label="Add soffit (room center)"
              onClick={() =>
                done(() => {
                  addSoffitAt();
                  usePerspectiveStore.getState().showToast("Added soffit");
                })
              }
            />
            <MenuItem
              id="menu-room-add-hatch-center"
              label="Add floor hatch (room center)"
              onClick={() =>
                done(() => {
                  addFloorHatchAt();
                  usePerspectiveStore
                    .getState()
                    .showToast("Added floor hatch");
                })
              }
            />
          </>
        }
      />
      <MenuItem
        id="menu-room-auto-tiles"
        label="Auto tile bands above worktops"
        icon={<Icon>▦</Icon>}
        onClick={() =>
          done(() => {
            const n = autoCreateTileBandsAboveWorktops({
              finish: { materialId: "tile-ceramic-white" },
            });
            usePerspectiveStore
              .getState()
              .showToast(
                n > 0
                  ? `Tile bands: ${n}`
                  : "No wall-run worktops for tile bands",
              );
          })
        }
      />
      <MenuItem
        id="menu-room-worktop-splash"
        label="Splash / upstand on selected worktop…"
        icon={<Icon>▮</Icon>}
        submenu={
          <>
            <MenuItem
              id="menu-room-splash-upstand-100"
              label="Laminate upstand 100 mm"
              onClick={() =>
                done(() => {
                  const result = assignSplashPresetToSelected("upstand-100");
                  usePerspectiveStore
                    .getState()
                    .showToast(
                      result.ok
                        ? "Applied laminate upstand 100 mm"
                        : result.reason,
                    );
                })
              }
            />
            <MenuItem
              id="menu-room-splash-tile-200"
              label="Tile splash 200 mm"
              onClick={() =>
                done(() => {
                  const result = assignSplashPresetToSelected("tile-200");
                  usePerspectiveStore
                    .getState()
                    .showToast(
                      result.ok
                        ? `Tile splash 200 mm${
                            result.tileBandId ? " + band" : ""
                          }`
                        : result.reason,
                    );
                })
              }
            />
            <MenuItem
              id="menu-room-splash-combined"
              label="Upstand + tile (combined)"
              onClick={() =>
                done(() => {
                  const result = assignSplashPresetToSelected("combined-100");
                  usePerspectiveStore
                    .getState()
                    .showToast(
                      result.ok
                        ? "Applied combined splash"
                        : result.reason,
                    );
                })
              }
            />
            <MenuItem
              id="menu-room-edge-bullnose"
              label="Edge profile: bullnose"
              onClick={() =>
                done(() => {
                  const result = assignEdgeProfileToSelected("bullnose");
                  usePerspectiveStore
                    .getState()
                    .showToast(
                      result.ok
                        ? "Edge profile: full bullnose"
                        : result.reason,
                    );
                })
              }
            />
          </>
        }
      />
      <MenuItem
        id="menu-room-draw-tile-rect"
        label="Draw tile rectangle (plan=floor / elev=wall)"
        icon={<Icon>□</Icon>}
        onClick={() =>
          done(() => {
            useEditStore.getState().beginDrawTile("rect");
            usePerspectiveStore
              .getState()
              .showToast("Tile rect: plan floor or elevation wall");
          })
        }
      />
      <MenuItem
        id="menu-room-draw-tile-poly"
        label="Draw tile polygon (free-draw)"
        icon={<Icon>⬠</Icon>}
        onClick={() =>
          done(() => {
            useEditStore.getState().beginDrawTile("poly");
            usePerspectiveStore
              .getState()
              .showToast("Tile polygon: click verts, Enter to close");
          })
        }
      />
      <MenuItem
        id="menu-room-decor-library"
        label="Place décor object"
        icon={<Icon>◇</Icon>}
        submenu={
          <>
            {decorCatalogueArticles().map((a) => (
              <MenuItem
                key={a.code}
                id={`menu-room-decor-${a.code}`}
                label={`${a.description} (${a.code})`}
                onClick={() =>
                  done(() => {
                    useEditStore.getState().beginPlaceDecor(a.code);
                    usePerspectiveStore
                      .getState()
                      .showToast(`Click plan to place ${a.code}`);
                  })
                }
              />
            ))}
          </>
        }
      />
      <MenuItem
        id="menu-room-cabinet-run"
        label="Fillers / run / island / corner"
        icon={<Icon>▣</Icon>}
        submenu={
          <>
            <MenuItem
              id="menu-room-filler-between"
              label="Insert filler between two cabinets…"
              onClick={() =>
                done(() => {
                  const r = insertFillerBetweenSelection();
                  usePerspectiveStore
                    .getState()
                    .showToast(
                      r.added > 0
                        ? "Inserted gap filler"
                        : (r.reason ?? "Could not insert filler"),
                    );
                })
              }
            />
            <MenuItem
              id="menu-room-filler-auto"
              label="Auto-fill run gaps"
              onClick={() =>
                done(() => {
                  const { added } = autoFillRunGaps();
                  usePerspectiveStore
                    .getState()
                    .showToast(
                      added > 0
                        ? `Auto-added ${added} filler${added === 1 ? "" : "s"}`
                        : "No run gaps to fill",
                    );
                })
              }
            />
            <MenuItem
              id="menu-room-filler-wall-left"
              label="Wall-end filler (left)"
              onClick={() =>
                done(() => {
                  const r = addWallEndFillerForSelection("left");
                  usePerspectiveStore
                    .getState()
                    .showToast(
                      r.added > 0
                        ? `Added ${r.added} wall-end filler${r.added === 1 ? "" : "s"}`
                        : (r.reason ?? "No wall-end gap"),
                    );
                })
              }
            />
            <MenuItem
              id="menu-room-align-flush"
              label="Align — flush fronts"
              onClick={() =>
                done(() => {
                  const { moved } = alignSelectedCabinetsFlushFront();
                  usePerspectiveStore
                    .getState()
                    .showToast(
                      moved > 0
                        ? `Aligned ${moved} cabinet${moved === 1 ? "" : "s"}`
                        : "Select 2+ cabinets to align",
                    );
                })
              }
            />
            <MenuItem
              id="menu-room-align-wall-face"
              label="Align — flush back to wall"
              onClick={() =>
                done(() => {
                  const { moved, reason } = alignSelectedCabinetsToWallFace();
                  usePerspectiveStore
                    .getState()
                    .showToast(
                      moved > 0
                        ? `Flushed ${moved} cabinet${moved === 1 ? "" : "s"} to wall`
                        : (reason ?? "Select cabinet(s) near a wall"),
                    );
                })
              }
            />
            <MenuItem
              id="menu-room-wall-face-rotate"
              label={
                getWallFaceAlignRotate()
                  ? "Face wall when flushing — on ✓"
                  : "Face wall when flushing — off"
              }
              onClick={() =>
                done(() => {
                  const on = toggleWallFaceAlignRotate();
                  usePerspectiveStore
                    .getState()
                    .showToast(
                      on
                        ? "Face wall when flushing: on"
                        : "Face wall when flushing: off (translate only)",
                    );
                })
              }
            />
            <MenuItem
              id="menu-room-align-face-and-flush"
              label="Align + face wall — rotate then flush"
              onClick={() =>
                done(() => {
                  const { moved, reason } =
                    alignSelectedCabinetsFaceAndFlushToWall();
                  usePerspectiveStore
                    .getState()
                    .showToast(
                      moved > 0
                        ? `Faced + flushed ${moved} cabinet${moved === 1 ? "" : "s"}`
                        : (reason ?? "Select cabinet(s) near a wall"),
                    );
                })
              }
            />
            <MenuItem
              id="menu-room-distribute-gaps"
              label="Distribute — equal gaps"
              onClick={() =>
                done(() => {
                  const { moved } = distributeSelectedCabinetsEqualGaps();
                  usePerspectiveStore
                    .getState()
                    .showToast(
                      moved > 0
                        ? `Distributed ${moved} cabinet${moved === 1 ? "" : "s"}`
                        : "Select 3+ cabinets to distribute",
                    );
                })
              }
            />
            <MenuItem
              id="menu-room-place-corner"
              label="Place corner cabinet (L-snap)…"
              onClick={() =>
                done(() => {
                  useEditStore.getState().beginPlaceCornerCabinet();
                  useEditStore.getState().setViewFocus("plan");
                  usePerspectiveStore
                    .getState()
                    .showToast("Click near a wall corner on Plan");
                })
              }
            />
            <MenuItem
              id="menu-room-place-island-run"
              label="Place island / freestanding run…"
              onClick={() =>
                done(() => {
                  useEditStore
                    .getState()
                    .beginPlaceIslandRun({ solidIsland: false, unitCount: 3 });
                  useEditStore.getState().setViewFocus("plan");
                  usePerspectiveStore
                    .getState()
                    .showToast("Click plan to place island run");
                })
              }
            />
            <MenuItem
              id="menu-room-place-island-solid"
              label="Place solid island (IS1800)…"
              onClick={() =>
                done(() => {
                  useEditStore
                    .getState()
                    .beginPlaceIslandRun({ solidIsland: true });
                  useEditStore.getState().setViewFocus("plan");
                  usePerspectiveStore
                    .getState()
                    .showToast("Click plan to place solid island");
                })
              }
            />
            <MenuItem
              id="menu-room-island-align"
              label="Align island / freestanding run"
              onClick={() =>
                done(() => {
                  const { moved } = alignSelectedIslandRun();
                  usePerspectiveStore
                    .getState()
                    .showToast(
                      moved > 0
                        ? `Aligned ${moved} island unit${moved === 1 ? "" : "s"}`
                        : "Select 2+ freestanding / island units",
                    );
                })
              }
            />
            <MenuItem
              id="menu-room-island-distribute"
              label="Distribute island / freestanding run"
              onClick={() =>
                done(() => {
                  const { moved } = distributeSelectedIslandRun();
                  usePerspectiveStore
                    .getState()
                    .showToast(
                      moved > 0
                        ? `Distributed ${moved} island unit${moved === 1 ? "" : "s"}`
                        : "Select 3+ freestanding / island units",
                    );
                })
              }
            />
            <MenuItem
              id="menu-room-island-fillers"
              label="Auto-fill island run gaps"
              onClick={() =>
                done(() => {
                  const { added } = autoFillIslandRunGaps();
                  usePerspectiveStore
                    .getState()
                    .showToast(
                      added > 0
                        ? `Added ${added} island filler${added === 1 ? "" : "s"}`
                        : "No island-run gaps",
                    );
                })
              }
            />
            <MenuItem
              id="menu-room-island-worktop"
              label="Auto worktop on island run"
              onClick={() =>
                done(() => {
                  const id = addWorktopOnIslandSelection();
                  usePerspectiveStore
                    .getState()
                    .showToast(
                      id
                        ? "Added island worktop"
                        : "Select island / freestanding base units",
                    );
                })
              }
            />
          </>
        }
      />
      <MenuItem
        id="menu-room-coverings"
        label="Cornice / pelmet / plinth / skirting"
        icon={<Icon>▬</Icon>}
        submenu={
          <>
            <MenuItem
              id="menu-room-plinth-height-default"
              label={`Project plinth height (${getProjectPlinthHeightMm()} mm)…`}
              onClick={() =>
                done(() => {
                  const raw = window.prompt(
                    "Project default plinth height (mm)",
                    String(getProjectPlinthHeightMm()),
                  );
                  if (raw == null) return;
                  const n = Number(raw);
                  if (!Number.isFinite(n)) return;
                  const ok = setProjectPlinthHeightMm(n);
                  usePerspectiveStore
                    .getState()
                    .showToast(
                      ok
                        ? `Project plinth default → ${getProjectPlinthHeightMm()} mm`
                        : "Could not set project plinth height",
                    );
                })
              }
            />
            <MenuItem
              id="menu-room-plinth-height-shop"
              label={`Shop plinth height (${getShopPlinthHeightMm()} mm)…`}
              onClick={() =>
                done(() => {
                  const raw = window.prompt(
                    "Shop default plinth height (mm) — seeds new projects",
                    String(getShopPlinthHeightMm()),
                  );
                  if (raw == null) return;
                  const n = Number(raw);
                  if (!Number.isFinite(n)) return;
                  const h = setShopPlinthHeightMm(n);
                  usePerspectiveStore
                    .getState()
                    .showToast(`Shop plinth default → ${h} mm`);
                })
              }
            />
            <MenuItem
              id="menu-room-plinth-height-apply"
              label="Apply plinth height to all base plinths / skirting"
              onClick={() =>
                done(() => {
                  const r = applyGlobalPlinthHeightInScene({
                    heightMm: getProjectPlinthHeightMm(),
                    updateProjectDefault: true,
                  });
                  const n = r.updatedPlinths + r.updatedSkirtings;
                  usePerspectiveStore
                    .getState()
                    .showToast(
                      n > 0
                        ? `Applied ${r.heightMm} mm → ${r.updatedPlinths} plinth, ${r.updatedSkirtings} skirting`
                        : `No plinth/skirting to update (${r.heightMm} mm default kept)`,
                    );
                })
              }
            />
            <MenuSeparator />
            <MenuItem
              id="menu-room-plinth-runs"
              label="Add plinth runs under base cabinets"
              onClick={() =>
                done(() => {
                  const { added } = addPlinthsUnderBaseCabinets({
                    asRuns: true,
                  });
                  usePerspectiveStore
                    .getState()
                    .showToast(
                      added > 0
                        ? `Added ${added} plinth strip${added === 1 ? "" : "s"}`
                        : "No base cabinets need plinths",
                    );
                })
              }
            />
            <MenuItem
              id="menu-room-plinth-deepen"
              label="Deepen thin plinths (→ 150 mm)"
              onClick={() =>
                done(() => {
                  const { updated } = deepenThinPlinthsInScene();
                  usePerspectiveStore
                    .getState()
                    .showToast(
                      updated > 0
                        ? `Deepened ${updated} thin plinth${updated === 1 ? "" : "s"}`
                        : "No thin plinths to deepen",
                    );
                })
              }
            />
            <MenuItem
              id="menu-room-skirting-runs"
              label="Add skirting / toe-kick along base runs"
              onClick={() =>
                done(() => {
                  const { added } = addSkirtingsAlongBaseRuns({
                    asRuns: true,
                    syncWithPlinthHeight: true,
                  });
                  usePerspectiveStore
                    .getState()
                    .showToast(
                      added > 0
                        ? `Added ${added} skirting strip${added === 1 ? "" : "s"}`
                        : "No base cabinets need skirting",
                    );
                })
              }
            />
            <MenuItem
              id="menu-room-skirting-deepen"
              label="Deepen thin skirting (→ 150 mm)"
              onClick={() =>
                done(() => {
                  const { updated } = deepenThinSkirtingsInScene();
                  usePerspectiveStore
                    .getState()
                    .showToast(
                      updated > 0
                        ? `Deepened ${updated} skirting strip${updated === 1 ? "" : "s"}`
                        : "No thin skirting to deepen",
                    );
                })
              }
            />
            <MenuItem
              id="menu-room-skirting-sync-plinth"
              label="Sync skirting height with plinth"
              onClick={() =>
                done(() => {
                  const { updated } = syncSkirtingWithPlinthHeightsInScene();
                  usePerspectiveStore
                    .getState()
                    .showToast(
                      updated > 0
                        ? `Synced ${updated} skirting height${updated === 1 ? "" : "s"}`
                        : "No skirting to sync with plinth",
                    );
                })
              }
            />
            <MenuItem
              id="menu-room-cornice-runs"
              label="Add cornice along wall-cabinet runs"
              onClick={() =>
                done(() => {
                  const { added } = addCorniceForWallCabinets({
                    asRuns: true,
                  });
                  usePerspectiveStore
                    .getState()
                    .showToast(
                      added > 0
                        ? `Added ${added} cornice run${added === 1 ? "" : "s"}`
                        : "No wall cabinets for cornice",
                    );
                })
              }
            />
            <MenuItem
              id="menu-room-pelmet-runs"
              label="Add light pelmets along wall-cabinet runs"
              onClick={() =>
                done(() => {
                  const { added } = addLightPelmetsForWallCabinets({
                    asRuns: true,
                  });
                  usePerspectiveStore
                    .getState()
                    .showToast(
                      added > 0
                        ? `Added ${added} pelmet run${added === 1 ? "" : "s"}`
                        : "No wall cabinets for light pelmets",
                    );
                })
              }
            />
            <MenuItem
              id="menu-room-covering-auto"
              label="Auto covering runs (plinth + skirting + cornice + pelmet)"
              onClick={() =>
                done(() => {
                  const r = autoGenerateCoveringRuns();
                  const n =
                    r.plinths + r.skirtings + r.cornices + r.pelmets;
                  usePerspectiveStore
                    .getState()
                    .showToast(
                      n > 0
                        ? `Coverings: ${r.plinths} plinth, ${r.skirtings} skirting, ${r.cornices} cornice, ${r.pelmets} pelmet`
                        : "No coverings needed",
                    );
                })
              }
            />
          </>
        }
      />
      <MenuItem
        id="menu-room-wall-features"
        label="Feature panels / rails / wall skirting"
        icon={<Icon>▮</Icon>}
        disabled={!hasWall}
        submenu={
          <>
            <MenuItem
              id="menu-room-add-wall-skirting"
              label="Add wall skirting on active wall"
              disabled={!hasWall}
              onClick={() =>
                done(() => {
                  const ids = addWallSkirtingOnSelectedWall();
                  usePerspectiveStore
                    .getState()
                    .showToast(
                      ids.length > 0
                        ? `Added ${ids.length} wall skirting strip${ids.length === 1 ? "" : "s"}`
                        : "Select a wall first (or wall fully open)",
                    );
                })
              }
            />
            <MenuItem
              id="menu-room-add-wall-skirting-all"
              label="Add wall skirting on all walls"
              disabled={!hasWall}
              onClick={() =>
                done(() => {
                  const { added } = addWallSkirtingOnAllWalls();
                  usePerspectiveStore
                    .getState()
                    .showToast(
                      added > 0
                        ? `Added ${added} wall skirting strip${added === 1 ? "" : "s"}`
                        : "All walls already have wall skirting",
                    );
                })
              }
            />
            <MenuItem
              id="menu-room-add-dado"
              label="Add dado rail"
              disabled={!hasWall}
              onClick={() =>
                done(() => {
                  const id = addWallFeatureOnSelectedWall("dadoRail");
                  usePerspectiveStore
                    .getState()
                    .showToast(id ? "Added dado rail" : "Select a wall first");
                })
              }
            />
            <MenuItem
              id="menu-room-add-picture-rail"
              label="Add picture rail"
              disabled={!hasWall}
              onClick={() =>
                done(() => {
                  const id = addWallFeatureOnSelectedWall("pictureRail");
                  usePerspectiveStore
                    .getState()
                    .showToast(
                      id ? "Added picture rail" : "Select a wall first",
                    );
                })
              }
            />
            <MenuItem
              id="menu-room-add-feature-panel"
              label="Add feature panel"
              disabled={!hasWall}
              onClick={() =>
                done(() => {
                  const id = addWallFeatureOnSelectedWall("featurePanel");
                  usePerspectiveStore
                    .getState()
                    .showToast(
                      id ? "Added feature panel" : "Select a wall first",
                    );
                })
              }
            />
          </>
        }
      />
      <MenuSeparator />
      <MenuItem
        id="menu-room-layers"
        label="Show / hide layers"
        icon={<Icon>👁</Icon>}
        submenu={
          <>
            {LAYER_ORDER.map((layer) => (
              <MenuItem
                key={layer}
                id={`menu-room-layer-${layer}`}
                label={PLAN_LAYER_LABELS[layer]}
                checked={scene.layers[layer] !== false}
                onClick={() => toggleLayerVisible(layer)}
              />
            ))}
          </>
        }
      />
      <MenuItem
        id="menu-room-layer-presets"
        label="Layer presets"
        icon={<Icon>▦</Icon>}
        submenu={
          <>
            {BUILTIN_LAYER_PRESETS.map((p) => (
              <MenuItem
                key={p.id}
                id={`menu-room-preset-${p.id}`}
                label={
                  LAYER_PRESET_LABELS[p.id as BuiltinLayerPresetId] ?? p.name
                }
                checked={scene.activeLayerPresetId === p.id}
                onClick={() =>
                  done(() => {
                    applyLayerPreset(p.id);
                    usePerspectiveStore
                      .getState()
                      .showToast(`Layer preset: ${p.name}`);
                  })
                }
              />
            ))}
            {listLayerPresets(scene.customLayerPresets)
              .filter((p) => p.custom)
              .map((p) => (
                <MenuItem
                  key={p.id}
                  id={`menu-room-preset-custom-${p.id}`}
                  label={p.name}
                  checked={scene.activeLayerPresetId === p.id}
                  onClick={() =>
                    done(() => {
                      applyLayerPreset(p.id);
                      usePerspectiveStore
                        .getState()
                        .showToast(`Layer preset: ${p.name}`);
                    })
                  }
                />
              ))}
            <MenuSeparator />
            <MenuItem
              id="menu-room-preset-save"
              label="Save current layers as preset…"
              onClick={() =>
                done(() => {
                  const name = window.prompt("Preset name", "My layers");
                  if (!name?.trim()) return;
                  saveCurrentLayersAsPreset(name.trim());
                  usePerspectiveStore
                    .getState()
                    .showToast(
                      `Saved layer preset “${name.trim()}” (.scproj)`,
                    );
                })
              }
            />
          </>
        }
      />
      <MenuSeparator />
      <MenuItem
        id="menu-room-snap"
        label="Snap to grid"
        icon={<Icon>#</Icon>}
        checked={scene.snapEnabled}
        onClick={() => setSnapEnabled(!scene.snapEnabled)}
      />
      <MenuItem
        id="menu-room-grid"
        label="Show plan grid"
        icon={<Icon>#</Icon>}
        checked={gridVisible}
        onClick={() => setGridVisible(!gridVisible)}
      />
      <MenuItem
        id="menu-room-snap-step"
        label={`Snap step (${scene.snapMm} mm)`}
        submenu={
          <>
            {SNAP_PRESETS.map((step) => (
              <MenuItem
                key={step}
                label={`${step} mm`}
                checked={scene.snapMm === step}
                onClick={() =>
                  done(() => {
                    setSnapMm(step);
                    setSnapEnabled(true);
                  })
                }
              />
            ))}
            <MenuSeparator />
            <MenuItem
              label="Custom…"
              onClick={() =>
                done(() => {
                  const raw = window.prompt(
                    "Snap step (mm)",
                    String(scene.snapMm),
                  );
                  if (raw == null) return;
                  const n = Number(raw);
                  if (!Number.isFinite(n)) return;
                  setSnapMm(n);
                  setSnapEnabled(true);
                })
              }
            />
          </>
        }
      />
    </MenuPanel>
  );
}
