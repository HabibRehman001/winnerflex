import {
  cloudStatusLabel,
  cloudStatusTone,
  useCloudStore,
} from "./cloudStore.js";
import { denyUnlessFeature } from "./featureFlagsStore.js";
import {
  addDesignAlternative,
  deleteDesignAlternative,
  dismissRecoveryOffer,
  duplicateDesignAlternative,
  renameDesignAlternative,
  restoreRecoveryOffer,
  switchDesignAlternative,
  useProjectStatus,
} from "./projectStore.js";
import { usePerspectiveStore } from "./perspectiveStore.js";
import {
  addSpace,
  deleteSpace,
  duplicateSpace,
  listSpaces,
  renameSpace,
  switchSpace,
  useCadScene,
} from "./sceneStore.js";
import { useShellModulesStore } from "./shellModulesStore.js";

const APP_VERSION = "StudioCAD 12.6a4";
const APP_BUILD = "308780";
const USER_PLACEHOLDER = "Designer";

/**
 * WF-style dark title chrome: app version + project subtitle + design-alt tabs
 * + cloud status + window controls.
 * Project number / dirty flag come from @studiocad/project via projectStore.
 *
 * Undo history: switching tabs parks/restores per-alternative undo stacks for
 * the session. History is not persisted in .scproj — open/new clears stacks.
 *
 * Wave 11 · Lane 15: autosave / vault recovery banner under the title row.
 */
export function TitleBar() {
  const scene = useCadScene();
  const project = useProjectStatus();
  const recoveryOffer = project.recoveryOffer;
  const showToast = usePerspectiveStore((s) => s.showToast);
  const cloudStatus = useCloudStore((s) => s.status);
  const signedIn = useCloudStore((s) => s.signedIn);
  const userDisplayName = useCloudStore((s) => s.userDisplayName);
  const requestOpenPanel = useCloudStore((s) => s.requestOpenPanel);
  const name = project.header?.name || scene.projectName;
  const nr = project.number != null ? String(project.number) : null;
  const dirty = project.dirty ? " *" : "";
  const activeAlt = project.alternatives.find((a) => a.active);
  const designLabel = activeAlt?.name ?? "Design";
  const roomLabel = scene.roomName?.trim() || "Kitchen";
  const branding = useShellModulesStore((s) => s.branding);
  const orgName = useShellModulesStore((s) => s.orgPrefs.orgName);
  const orgLabel =
    branding.shopName?.trim() ||
    orgName?.trim() ||
    "StudioCAD";
  const userLabel = signedIn ? userDisplayName : USER_PLACEHOLDER;
  const subtitleParts = [
    nr ? `(${nr})` : null,
    name,
    roomLabel,
    `${designLabel}${dirty}`,
    orgLabel,
  ].filter(Boolean);
  const subtitle = subtitleParts.join(" - ");
  const tone = cloudStatusTone(cloudStatus);
  const cloudTitle = `${cloudStatusLabel(cloudStatus)}${
    signedIn ? ` · ${userDisplayName}` : ""
  }`;
  const alts = project.alternatives.length
    ? project.alternatives
    : [{ id: "alt-1", name: "Design 1", dirty: false, active: true }];
  const spaces = listSpaces();
  const multiSpace = spaces.length > 1;

  const recoveryWhen = recoveryOffer
    ? new Date(recoveryOffer.savedAt).toLocaleString()
    : "";
  const recoverySourceLabel =
    recoveryOffer?.source === "backup" ? "local backup" : "autosave";

  return (
    <div className="cad-titlebar-stack" id="cad-titlebar-stack">
      <div className="cad-titlebar" id="cad-titlebar">
        <div className="cad-titlebar-main">
          <span className="cad-titlebar-app">
            {APP_VERSION} [{APP_BUILD}]
          </span>
          <span className="cad-titlebar-user">({userLabel})</span>
          <span className="cad-titlebar-sep">-</span>
          <span className="cad-titlebar-project">{subtitle}</span>
        </div>
        <div className="cad-titlebar-trailing">
          <button
            type="button"
            className={`cad-titlebar-cloud tone-${tone}`}
            id="titlebar-cloud-status"
            title={cloudTitle}
            aria-label={cloudTitle}
            onClick={() => {
              const denied = denyUnlessFeature("cloud");
              if (denied) {
                usePerspectiveStore.getState().showToast(denied);
                return;
              }
              requestOpenPanel();
            }}
          >
            <svg
              className="cad-titlebar-cloud-ico"
              viewBox="0 0 16 16"
              width="14"
              height="14"
              aria-hidden
            >
              <path
                fill="currentColor"
                d="M12.5 7.2A3.2 3.2 0 0 0 6.4 6a2.7 2.7 0 0 0-.2 5.4h6.1a2.4 2.4 0 0 0 .2-4.2z"
              />
            </svg>
            <span className="cad-titlebar-cloud-label" id="titlebar-cloud-label">
              {cloudStatusLabel(cloudStatus)}
            </span>
          </button>
          {window.studioCadDesktop ? null : <div className="cad-window-controls" aria-hidden="true">
            <button type="button" className="cad-win-btn" title="Minimize" tabIndex={-1}>
              ─
            </button>
            <button type="button" className="cad-win-btn" title="Maximize" tabIndex={-1}>
              □
            </button>
            <button type="button" className="cad-win-btn close" title="Close" tabIndex={-1}>
              ×
            </button>
          </div>}
        </div>
      </div>
      {recoveryOffer ? (
        <div
          className="cad-recovery-banner"
          id="cad-autosave-recovery-banner"
          role="status"
          aria-live="polite"
        >
          <span className="cad-recovery-banner-msg" id="cad-autosave-recovery-msg">
            Recover “{recoveryOffer.projectName}” from {recoverySourceLabel}
            {recoveryWhen ? ` (${recoveryWhen})` : ""}? Newer than last open.
          </span>
          <div className="cad-recovery-banner-actions">
            <button
              type="button"
              className="cad-recovery-btn cad-recovery-btn-restore"
              id="cad-autosave-recovery-restore"
              onClick={() => {
                void (async () => {
                  const ok = await restoreRecoveryOffer();
                  showToast(
                    ok
                      ? `Restored ${recoverySourceLabel}`
                      : "Recovery restore failed",
                  );
                })();
              }}
            >
              Restore
            </button>
            <button
              type="button"
              className="cad-recovery-btn cad-recovery-btn-dismiss"
              id="cad-autosave-recovery-dismiss"
              onClick={() => {
                dismissRecoveryOffer();
                showToast("Recovery dismissed");
              }}
            >
              Dismiss
            </button>
          </div>
        </div>
      ) : null}
      <div
        className={`cad-space-tabs${multiSpace ? " is-multi" : ""}`}
        id="cad-space-tabs"
        role="tablist"
        aria-label="Rooms and spaces"
      >
        {spaces.map((sp) => (
          <button
            key={sp.id}
            type="button"
            role="tab"
            id={`cad-space-tab-${sp.id}`}
            className={`cad-space-tab${sp.active ? " active" : ""}`}
            aria-selected={sp.active}
            title={
              sp.active
                ? `${sp.name} (active)`
                : `${sp.name} — click to activate`
            }
            onClick={() => {
              if (!sp.active) {
                const ok = switchSpace(sp.id);
                if (ok) {
                  usePerspectiveStore
                    .getState()
                    .showToast(`Switched to ${sp.name}`);
                }
              }
            }}
            onDoubleClick={() => renameSpace(sp.id)}
          >
            <span className="cad-space-tab-label">{sp.name}</span>
          </button>
        ))}
        <button
          type="button"
          className="cad-space-tab cad-space-tab-add"
          id="cad-space-tab-add"
          title="Add room / space"
          aria-label="Add room or space"
          onClick={() => {
            const name = window.prompt(
              "New space name",
              `Room ${spaces.length + 1}`,
            );
            if (name == null) return;
            const id = addSpace(name.trim() || undefined);
            if (id) {
              usePerspectiveStore
                .getState()
                .showToast(`Added space “${name.trim() || "Room"}”`);
            }
          }}
        >
          +
        </button>
        <div className="cad-space-tab-actions">
          <button
            type="button"
            className="cad-space-action"
            id="cad-space-duplicate"
            title="Duplicate active space"
            onClick={() => {
              const active = spaces.find((s) => s.active);
              const id = duplicateSpace(
                active ? `${active.name} copy` : undefined,
              );
              if (id) {
                usePerspectiveStore
                  .getState()
                  .showToast("Duplicated space");
              }
            }}
          >
            Duplicate
          </button>
          <button
            type="button"
            className="cad-space-action"
            id="cad-space-rename"
            title="Rename active space"
            onClick={() => {
              const active = spaces.find((s) => s.active);
              if (active) renameSpace(active.id);
            }}
          >
            Rename
          </button>
          <button
            type="button"
            className="cad-space-action"
            id="cad-space-delete"
            title="Delete active space"
            disabled={spaces.length <= 1}
            onClick={() => {
              const active = spaces.find((s) => s.active);
              if (!active) return;
              deleteSpace(active.id);
            }}
          >
            Delete
          </button>
        </div>
      </div>
      <div
        className="cad-alt-tabs"
        id="cad-design-alt-tabs"
        role="tablist"
        aria-label="Design alternatives"
      >
        {alts.map((alt) => (
          <button
            key={alt.id}
            type="button"
            role="tab"
            id={`cad-alt-tab-${alt.id}`}
            className={`cad-alt-tab${alt.active ? " active" : ""}${alt.dirty ? " dirty" : ""}`}
            aria-selected={alt.active}
            title={
              alt.dirty
                ? `${alt.name} (unsaved changes)`
                : `${alt.name} — click to activate`
            }
            onClick={() => {
              if (!alt.active) switchDesignAlternative(alt.id);
            }}
            onDoubleClick={() => renameDesignAlternative(alt.id)}
          >
            <span className="cad-alt-tab-label">{alt.name}</span>
            {alt.dirty ? <span className="cad-alt-tab-dirty">*</span> : null}
          </button>
        ))}
        <button
          type="button"
          className="cad-alt-tab cad-alt-tab-add"
          id="cad-alt-tab-add"
          title="Add design alternative"
          aria-label="Add design alternative"
          onClick={() => addDesignAlternative()}
        >
          +
        </button>
        <div className="cad-alt-tab-actions">
          <button
            type="button"
            className="cad-alt-action"
            id="cad-alt-duplicate"
            title="Duplicate active design"
            onClick={() => duplicateDesignAlternative()}
          >
            Duplicate
          </button>
          <button
            type="button"
            className="cad-alt-action"
            id="cad-alt-rename"
            title="Rename active design"
            onClick={() => renameDesignAlternative()}
          >
            Rename
          </button>
          <button
            type="button"
            className="cad-alt-action"
            id="cad-alt-delete"
            title="Delete active design"
            disabled={alts.length <= 1}
            onClick={() => deleteDesignAlternative()}
          >
            Delete
          </button>
        </div>
      </div>
    </div>
  );
}
