import {
  useEffect,
  useRef,
  useState,
  type RefObject,
} from "react";
import { useCloudStore } from "./cloudStore.js";
import { DesignMenu } from "./DesignMenu.js";
import { EditMenu } from "./EditMenu.js";
import { ImportGltfMenu } from "./ImportGltfMenu.js";
import { MenuItem, MenuPanel, MenuSeparator } from "./CadMenuPrimitives.js";
import { gltfAcceptAttr, probeGltfFiles } from "./gltfImport.js";
import { PerspectiveMenu } from "./PerspectiveMenu.js";
import { usePerspectiveStore } from "./perspectiveStore.js";
import { openProjectFromFile } from "./projectStore.js";
import { RoomMenu } from "./RoomMenu.js";
import {
  BUILTIN_LAYER_PRESETS,
  LAYER_PRESET_LABELS,
  type BuiltinLayerPresetId,
} from "./layerPresets.js";
import {
  addImportedGltf,
  applyLayerPreset,
  flipSectionLook,
  renumberPositionNumbers,
  toggleLayerVisible,
  togglePositionNumbersVisible,
  useCadScene,
} from "./sceneStore.js";
import {
  denyUnlessFeature,
  isFeatureEnabled,
  useFeatureFlagsStore,
} from "./featureFlagsStore.js";
import { useGlobalSettingsStore } from "./globalSettingsStore.js";
import {
  SHELL_MODULE_FEATURE_FLAGS,
  SHELL_MODULE_LABELS,
  useShellModulesStore,
  type ShellModuleId,
} from "./shellModulesStore.js";
import { useEditStore } from "./editStore.js";
import { useWorkflow } from "./workflow.js";

/** Winner Flex–style menu order (Object ≈ Room/object ops; Plan kept for CAD). */
const MENUS = [
  "Design",
  "Edit",
  "Object",
  "Tools",
  "Perspective",
  "Window",
  "Global settings",
  "Additional modules",
  "Help",
] as const;

const USER_PLACEHOLDER = "Designer";

export function MenuBar() {
  const [open, setOpen] = useState<string | null>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const openProjectRef = useRef<HTMLInputElement>(null);
  const designImportRef = useRef<HTMLInputElement>(null);
  const showToast = usePerspectiveStore((s) => s.showToast);
  const openShellModule = useShellModulesStore((s) => s.open);
  const stage = useWorkflow((state) => state.stage);
  const isDrawing = stage !== "setup" && stage !== "quote";
  /* Winner Flex shows the full menu strip during design — keep menus visible
   * once past setup (do not hide Object/Tools/Perspective by workflow stage). */
  const menus = MENUS.filter((label) => {
    if (label === "Object" || label === "Edit" || label === "Tools" || label === "Perspective") {
      return isDrawing || stage === "delivery";
    }
    if (label === "Window" || label === "Additional modules") {
      return stage === "setup" || isDrawing || stage === "delivery";
    }
    return true;
  });

  useEffect(() => setOpen(null), [stage]);

  const openModule = (id: ShellModuleId) => {
    openShellModule(id);
    setOpen(null);
  };

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (!barRef.current?.contains(e.target as Node)) setOpen(null);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [open]);

  useEffect(() => {
    const onImport = () => {
      designImportRef.current?.click();
    };
    window.addEventListener("studiocad:import-gltf", onImport);
    return () => window.removeEventListener("studiocad:import-gltf", onImport);
  }, []);

  const onDesignImportPicked = (selection: FileList | null) => {
    const files = Array.from(selection ?? []);
    if (designImportRef.current) designImportRef.current.value = "";
    if (files.length === 0) return;
    void (async () => {
      try {
        const probe = await probeGltfFiles(files);
        addImportedGltf(probe);
      } catch (err) {
        const message =
          err instanceof Error ? err.message : "Could not import the model.";
        showToast(`Import failed: ${message}`);
      }
    })();
  };

  return (
    <div className="cad-menubar" id="cad-menubar" ref={barRef}>
      <nav className="cad-menus" aria-label="Main">
        {menus.map((label) => {
          const isOpen = open === label;
          return (
            <div key={label} className={`cad-menu${isOpen ? " is-open" : ""}`}>
              <button
                type="button"
                className={isOpen ? "open" : undefined}
                id={`menu-${label.replace(/\s+/g, "-").toLowerCase()}`}
                onClick={() => setOpen((o) => (o === label ? null : label))}
                onMouseEnter={() => {
                  if (open != null) setOpen(label);
                }}
              >
                {label}
              </button>
              {isOpen ? (
                label === "Perspective" ? (
                  <PerspectiveMenu onClose={() => setOpen(null)} />
                ) : label === "Edit" ? (
                  <EditMenu onClose={() => setOpen(null)} />
                ) : label === "Design" ? (
                  <DesignMenu
                    onClose={() => setOpen(null)}
                    onOpenProject={() => openProjectRef.current?.click()}
                    onImportGltf={() => designImportRef.current?.click()}
                  />
                ) : label === "Object" ? (
                  <RoomMenu onClose={() => setOpen(null)} />
                ) : label === "Tools" ? (
                  <ImportGltfMenu onClose={() => setOpen(null)} />
                ) : label === "Window" || label === "Additional modules" ? (
                  <ModulesMenu
                    kind={label === "Window" ? "window" : "additional"}
                    onOpen={openModule}
                    onClose={() => setOpen(null)}
                  />
                ) : label === "Global settings" ? (
                  <GlobalSettingsMenu onClose={() => setOpen(null)} />
                ) : label === "Help" ? (
                  <HelpMenu onClose={() => setOpen(null)} />
                ) : (
                  <div className="cad-menu-dropdown">
                    <button type="button" disabled>
                      {label} commands (stub)
                    </button>
                  </div>
                )
              ) : null}
            </div>
          );
        })}
      </nav>
      <input
        ref={openProjectRef}
        id="menu-design-open-file"
        type="file"
          accept=".studiocad.json,.json,.scproj,application/json"
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) void openProjectFromFile(file);
        }}
      />
      <DesignGltfFileInput
        inputRef={designImportRef}
        onPicked={onDesignImportPicked}
      />
      <div className="cad-menubar-right">
        <button
          type="button"
          className="cad-help-btn"
          id="menubar-help"
          title="Help"
          onClick={() => setOpen((o) => (o === "Help" ? null : "Help"))}
        >
          ?
        </button>
        <span className="cad-menubar-user" id="menubar-user">
          {USER_PLACEHOLDER}
        </span>
      </div>
    </div>
  );
}

function DesignGltfFileInput({
  inputRef,
  onPicked,
}: {
  inputRef: RefObject<HTMLInputElement | null>;
  onPicked: (files: FileList | null) => void;
}) {
  return (
    <input
      ref={inputRef}
      id="menu-design-import-gltf-file"
      type="file"
      accept={gltfAcceptAttr()}
      multiple
      hidden
      onChange={(e) => onPicked(e.target.files)}
    />
  );
}

const WINDOW_MODULES: ShellModuleId[] = [
  "dashboard",
  "offer",
  "ordering",
  "crm",
  "survey",
];
const ADDITIONAL_MODULES: ShellModuleId[] = [
  "dashboard",
  "offer",
  "ordering",
  "crm",
  "survey",
];

function PlanMenu({ onClose }: { onClose: () => void }) {
  const scene = useCadScene();
  const setMode = useEditStore((s) => s.setMode);
  const setViewFocus = useEditStore((s) => s.setViewFocus);
  const showToast = usePerspectiveStore((s) => s.showToast);
  const posVisible =
    scene.layers.positionNumbers !== false &&
    scene.positionNumbers?.visible !== false;

  const done = (fn: () => void) => {
    fn();
    onClose();
  };

  return (
    <MenuPanel>
      <MenuItem
        id="menu-plan-zoom-all"
        label="Zoom all"
        onClick={() =>
          done(() => {
            window.dispatchEvent(new Event("studiocad:plan-zoom-all"));
          })
        }
      />
      <MenuSeparator />
      <MenuItem
        id="menu-plan-section-cut"
        label="Place section cut…"
        onClick={() =>
          done(() => {
            setViewFocus("plan");
            setMode("draw-section");
          })
        }
      />
      <MenuItem
        id="menu-plan-section-view"
        label="Sectional view"
        disabled={(scene.sectionPlanes ?? []).length === 0}
        onClick={() => done(() => setViewFocus("section"))}
      />
      <MenuItem
        id="menu-plan-flip-section"
        label="Flip section look"
        disabled={(scene.sectionPlanes ?? []).length === 0}
        onClick={() =>
          done(() => {
            if (flipSectionLook()) showToast("Section look flipped");
          })
        }
      />
      <MenuItem
        id="menu-plan-sections-layer"
        label="Show section marks"
        checked={scene.layers.sections !== false}
        onClick={() => done(() => toggleLayerVisible("sections"))}
      />
      <MenuSeparator />
      <MenuItem
        id="menu-plan-pos-numbers"
        label="Object position numbers"
        checked={posVisible}
        onClick={() => done(() => togglePositionNumbersVisible())}
      />
      <MenuItem
        id="menu-plan-renumber"
        label="Renumber articles"
        onClick={() =>
          done(() => {
            const n = renumberPositionNumbers();
            showToast(`Renumbered ${n} articles`);
          })
        }
      />
      <MenuSeparator />
      <MenuItem
        id="menu-plan-layer-presets"
        label="Layer presets"
        submenu={
          <>
            {BUILTIN_LAYER_PRESETS.map((p) => (
              <MenuItem
                key={p.id}
                id={`menu-plan-preset-${p.id}`}
                label={
                  LAYER_PRESET_LABELS[p.id as BuiltinLayerPresetId] ?? p.name
                }
                checked={scene.activeLayerPresetId === p.id}
                onClick={() =>
                  done(() => {
                    applyLayerPreset(p.id);
                    showToast(`Layer preset: ${p.name}`);
                  })
                }
              />
            ))}
          </>
        }
      />
    </MenuPanel>
  );
}

function GlobalSettingsMenu({ onClose }: { onClose: () => void }) {
  const openGlobal = useGlobalSettingsStore((s) => s.openDialog);
  const openFlags = useFeatureFlagsStore((s) => s.openSettings);
  const openOrgPrefs = useShellModulesStore((s) => s.openOrgPrefs);
  const openBranding = useShellModulesStore((s) => s.openBrandingSettings);
  return (
    <MenuPanel>
      <MenuItem
        id="menu-global-settings"
        label="Units, snap, locale & layers…"
        onClick={() => {
          openGlobal();
          onClose();
        }}
      />
      <MenuItem
        id="menu-global-org-prefs"
        label="Shop / org prefs…"
        onClick={() => {
          openOrgPrefs();
          onClose();
        }}
      />
      <MenuItem
        id="menu-global-branding"
        label="Presentation branding / title block…"
        onClick={() => {
          openBranding();
          onClose();
        }}
      />
      <MenuSeparator />
      <MenuItem
        id="menu-global-feature-flags"
        label="Feature flags / entitlement…"
        onClick={() => {
          openFlags();
          onClose();
        }}
      />
    </MenuPanel>
  );
}

function HelpMenu({ onClose }: { onClose: () => void }) {
  const openSettings = useFeatureFlagsStore((s) => s.openSettings);
  const openHelpCoverage = useFeatureFlagsStore((s) => s.openHelpCoverage);
  const showToast = usePerspectiveStore((s) => s.showToast);

  return (
    <MenuPanel>
      <MenuItem
        id="menu-help-coverage"
        label="Feature coverage honesty…"
        onClick={() => {
          openHelpCoverage();
          onClose();
        }}
      />
      <MenuItem
        id="menu-help-feature-flags"
        label="Feature flags / entitlement…"
        onClick={() => {
          openSettings();
          onClose();
        }}
      />
      <MenuItem
        id="menu-help-soft-edges"
        label="Soft-edges / ModelConverter honesty…"
        onClick={() => {
          void import("./SoftEdgesHonestyDialog.js").then((m) => {
            m.useSoftEdgesPrefs.getState().openDialog();
          });
          onClose();
        }}
      />
      <MenuSeparator />
      <MenuItem
        id="menu-help-about"
        label="About StudioCAD"
        onClick={() => {
          showToast(
            "StudioCAD CadShell — local demo chrome; not Winner Flex licensed software",
          );
          onClose();
        }}
      />
    </MenuPanel>
  );
}

function ModulesMenu({
  kind,
  onOpen,
  onClose,
}: {
  kind: "window" | "additional";
  onOpen: (id: ShellModuleId) => void;
  onClose: () => void;
}) {
  const ids = kind === "window" ? WINDOW_MODULES : ADDITIONAL_MODULES;
  const requestOpenCloudPanel = useCloudStore((s) => s.requestOpenPanel);
  const showcasePlaying = usePerspectiveStore((s) => s.showcasePlaying);
  const toggleShowcasePlaying = usePerspectiveStore(
    (s) => s.toggleShowcasePlaying,
  );
  const preview360Enabled = usePerspectiveStore((s) => s.preview360Enabled);
  const togglePreview360Enabled = usePerspectiveStore(
    (s) => s.togglePreview360Enabled,
  );
  const showToast = usePerspectiveStore((s) => s.showToast);
  const openCrmTab = useShellModulesStore((s) => s.openCrmTab);
  const openOrgPrefs = useShellModulesStore((s) => s.openOrgPrefs);
  const openBranding = useShellModulesStore((s) => s.openBrandingSettings);
  const openSettings = useFeatureFlagsStore((s) => s.openSettings);
  const flags = useFeatureFlagsStore((s) => s.flags);

  const tryFlag = (flag: Parameters<typeof denyUnlessFeature>[0], run: () => void) => {
    const denied = denyUnlessFeature(flag);
    if (denied) {
      showToast(denied);
      onClose();
      return;
    }
    run();
    onClose();
  };

  return (
    <MenuPanel>
      {kind === "window" ? (
        <>
          <MenuItem
            id="menu-window-settings"
            label="Settings · Feature flags…"
            onClick={() => {
              openSettings();
              onClose();
            }}
          />
          <MenuItem
            id="menu-window-org-prefs"
            label="Settings · Shop / org prefs…"
            onClick={() => {
              openOrgPrefs();
              onClose();
            }}
          />
          <MenuItem
            id="menu-window-branding"
            label="Settings · Presentation branding…"
            onClick={() => {
              openBranding();
              onClose();
            }}
          />
          <MenuItem disabled label="Viewport layout (stub)" />
        </>
      ) : (
        <MenuItem
          disabled
          label="Licensed modules (local flags — not Flex)"
        />
      )}
      <MenuSeparator />
      {kind === "window" ? (
        <MenuItem
          id="menu-window-dash-dock"
          label={
            flags.dashboard === false
              ? "Dashboard dock tab (flag off)"
              : "Dashboard dock tab"
          }
          onClick={() =>
            tryFlag("dashboard", () => {
              useShellModulesStore.getState().open("dashboard");
            })
          }
        />
      ) : null}
      {ids.map((id) => {
        const flag = SHELL_MODULE_FEATURE_FLAGS[id];
        const enabled = flags[flag] !== false;
        return (
          <MenuItem
            key={id}
            id={`menu-${kind}-${id}`}
            label={
              enabled
                ? SHELL_MODULE_LABELS[id]
                : `${SHELL_MODULE_LABELS[id]} (flag off)`
            }
            onClick={() => {
              if (!enabled) {
                showToast(denyUnlessFeature(flag) ?? "");
                onClose();
                return;
              }
              onOpen(id);
              onClose();
            }}
          />
        );
      })}
      <MenuItem
        id={`menu-${kind}-project-board`}
        label={
          flags.crm === false ? "Project board… (flag off)" : "Project board…"
        }
        onClick={() =>
          tryFlag("crm", () => {
            openCrmTab("board");
            showToast("Local Kanban only — not Flex Cloud");
          })
        }
      />
      <MenuItem
        id={`menu-${kind}-project-notes`}
        label={
          flags.crm === false
            ? "Project notes… (flag off)"
            : "Project notes…"
        }
        onClick={() =>
          tryFlag("crm", () => {
            openCrmTab("notes");
            showToast(
              "Local design changelog — saved with .scproj; not Flex Cloud audit",
            );
          })
        }
      />
      <MenuItem
        id={`menu-${kind}-trash`}
        label={
          flags.crm === false ? "Local trash… (flag off)" : "Local trash…"
        }
        onClick={() =>
          tryFlag("crm", () => {
            openCrmTab("trash");
            showToast("Local recycle bin — not Flex Cloud");
          })
        }
      />
      {kind === "additional" ? (
        <>
          <MenuSeparator />
          <MenuItem
            id="menu-additional-cloud-services"
            label={
              isFeatureEnabled("cloud")
                ? "CloudServices…"
                : "CloudServices… (flag off)"
            }
            onClick={() =>
              tryFlag("cloud", () => {
                requestOpenCloudPanel();
              })
            }
          />
          <MenuItem
            id="menu-additional-showcase"
            label={
              isFeatureEnabled("showcase")
                ? "Showcase orbit path"
                : "Showcase orbit path (flag off)"
            }
            checked={showcasePlaying}
            onClick={() =>
              tryFlag("showcase", () => {
                toggleShowcasePlaying();
                showToast(
                  usePerspectiveStore.getState().showcasePlaying
                    ? "Showcase orbit playing"
                    : "Showcase stopped",
                );
              })
            }
          />
          <MenuItem
            id="menu-additional-360-flag"
            label={
              isFeatureEnabled("preview360")
                ? "Enable 360° preview flag"
                : "Enable 360° preview flag (flag off)"
            }
            checked={preview360Enabled}
            onClick={() =>
              tryFlag("preview360", () => {
                togglePreview360Enabled();
                showToast(
                  usePerspectiveStore.getState().preview360Enabled
                    ? "360° preview unlocked"
                    : "360° preview locked",
                );
              })
            }
          />
        </>
      ) : null}
    </MenuPanel>
  );
}
