import { openArrayAlongWallDialog } from "./ArrayAlongWallDialog.js";
import {
  copySelected,
  cutSelected,
  deleteSelected,
  duplicateSelected,
  mirrorSelected,
  openHistoryListPanel,
  pasteClipboard,
  redo,
  selectAllObjects,
  undo,
  useHistoryFlags,
} from "./sceneStore.js";
import { EDIT_MODE_LABELS, useEditStore, type EditMode } from "./editStore.js";
import { MenuItem, MenuPanel, MenuSeparator } from "./CadMenuPrimitives.js";
import { usePerspectiveStore } from "./perspectiveStore.js";

function Icon({ children }: { children: string }) {
  return <span className="cad-menu-glyph">{children}</span>;
}

const MODES: EditMode[] = [
  "select",
  "move",
  "rotate",
  "measure",
  "annotate-text",
  "annotate-callout",
  "annotate-arrow",
  "annotate-pen",
  "draw-wall",
  "draw-false-wall",
  "draw-room",
  "draw-section",
];

export function EditMenu({ onClose }: { onClose: () => void }) {
  const { canUndo, canRedo, clipboardCount, undoLabel, redoLabel } =
    useHistoryFlags();
  const mode = useEditStore((s) => s.mode);
  const setMode = useEditStore((s) => s.setMode);
  const showToast = usePerspectiveStore((s) => s.showToast);

  const done = (fn: () => void) => {
    fn();
    onClose();
  };

  const undoMenuLabel =
    canUndo && undoLabel ? `Undo · ${undoLabel}` : "Undo";
  const redoMenuLabel =
    canRedo && redoLabel ? `Repeat · ${redoLabel}` : "Repeat";

  return (
    <MenuPanel>
      <MenuItem
        id="menu-edit-undo"
        label={undoMenuLabel}
        shortcut="Ctrl+Z"
        icon={<Icon>↶</Icon>}
        disabled={!canUndo}
        onClick={() => done(() => undo())}
      />
      <MenuItem
        id="menu-edit-repeat"
        label={redoMenuLabel}
        shortcut="Shift+Ctrl+Z"
        icon={<Icon>↷</Icon>}
        disabled={!canRedo}
        onClick={() => done(() => redo())}
      />
      <MenuItem
        id="menu-edit-history"
        label="History…"
        icon={<Icon>☰</Icon>}
        onClick={() => done(() => openHistoryListPanel())}
      />
      <MenuSeparator />
      <MenuItem
        id="menu-edit-cut"
        label="Cut"
        shortcut="Ctrl+X"
        icon={<Icon>✂</Icon>}
        onClick={() => done(() => cutSelected())}
      />
      <MenuItem
        id="menu-edit-copy"
        label="Copy"
        shortcut="Ctrl+C"
        icon={<Icon>⧉</Icon>}
        onClick={() => done(() => copySelected())}
      />
      <MenuItem
        id="menu-edit-paste"
        label="Paste"
        shortcut="Ctrl+V"
        icon={<Icon>📋</Icon>}
        disabled={clipboardCount === 0}
        onClick={() => done(() => pasteClipboard())}
      />
      <MenuItem
        id="menu-edit-delete"
        label="Delete"
        shortcut="Del"
        icon={<Icon>🗑</Icon>}
        onClick={() => done(() => deleteSelected())}
      />
      <MenuItem
        id="menu-edit-duplicate"
        label="Duplicate"
        shortcut="Ctrl+D"
        icon={<Icon>⧉+</Icon>}
        onClick={() => done(() => duplicateSelected())}
      />
      <MenuItem
        id="menu-edit-mirror"
        label="Mirror"
        icon={<Icon>⇆</Icon>}
        submenu={
          <>
            <MenuItem
              id="menu-edit-mirror-x"
              label="Across X"
              shortcut="Ctrl+Shift+M"
              onClick={() =>
                done(() => {
                  if (!mirrorSelected("x")) {
                    showToast("Select objects to mirror");
                  }
                })
              }
            />
            <MenuItem
              id="menu-edit-mirror-y"
              label="Across Y"
              onClick={() =>
                done(() => {
                  if (!mirrorSelected("y")) {
                    showToast("Select objects to mirror");
                  }
                })
              }
            />
            <MenuItem
              id="menu-edit-mirror-wall"
              label="Across active wall"
              onClick={() =>
                done(() => {
                  if (!mirrorSelected("wall")) {
                    showToast("Select objects + active wall to mirror");
                  }
                })
              }
            />
          </>
        }
      />
      <MenuItem
        id="menu-edit-array-along-wall"
        label="Array along wall…"
        icon={<Icon>⫸</Icon>}
        onClick={() => done(() => openArrayAlongWallDialog())}
      />
      <MenuSeparator />
      <MenuItem
        id="menu-edit-select-all"
        label="Select All"
        shortcut="Ctrl+A"
        icon={<Icon>⬚</Icon>}
        onClick={() => done(() => selectAllObjects())}
      />
      <MenuSeparator />
      <MenuItem
        id="menu-edit-mode"
        label="Mode"
        submenu={
          <>
            {MODES.map((m) => (
              <MenuItem
                key={m}
                label={EDIT_MODE_LABELS[m]}
                checked={mode === m}
                onClick={() => done(() => setMode(m))}
              />
            ))}
          </>
        }
      />
    </MenuPanel>
  );
}
