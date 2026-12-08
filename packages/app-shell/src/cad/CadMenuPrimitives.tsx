import {
  useEffect,
  useRef,
  useState,
  type ReactNode,
  type MouseEvent as ReactMouseEvent,
} from "react";
import { useWorkflow, workflowShowsMenuItem } from "./workflow.js";

export function MenuSeparator() {
  return <div className="cad-menu-sep" role="separator" />;
}

export function MenuItem({
  label,
  shortcut,
  icon,
  disabled,
  checked,
  submenu,
  onClick,
  id,
}: {
  label: string;
  shortcut?: string;
  icon?: ReactNode;
  disabled?: boolean;
  checked?: boolean;
  submenu?: ReactNode;
  onClick?: () => void;
  id?: string;
}) {
  const [open, setOpen] = useState(false);
  const visible = useWorkflow((state) => workflowShowsMenuItem(state.stage, id));
  const closeTimer = useRef<number | null>(null);

  const clearClose = () => {
    if (closeTimer.current != null) {
      window.clearTimeout(closeTimer.current);
      closeTimer.current = null;
    }
  };

  const scheduleClose = () => {
    clearClose();
    closeTimer.current = window.setTimeout(() => setOpen(false), 180);
  };

  useEffect(() => () => clearClose(), []);

  if (!visible) return null;

  const handleClick = (e: ReactMouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (disabled) return;
    if (submenu) {
      setOpen((o) => !o);
      return;
    }
    onClick?.();
  };

  return (
    <div
      className={`cad-menu-item-wrap${open ? " open" : ""}${disabled ? " disabled" : ""}`}
      onMouseEnter={() => {
        if (disabled) return;
        clearClose();
        if (submenu) setOpen(true);
      }}
      onMouseLeave={() => {
        if (submenu) scheduleClose();
      }}
    >
      <button
        type="button"
        id={id}
        className={`cad-menu-item${checked ? " checked" : ""}${open ? " hot" : ""}`}
        disabled={disabled}
        onMouseDown={(e) => e.preventDefault()}
        onClick={handleClick}
      >
        <span className="cad-menu-item-icon" aria-hidden>
          {checked ? (
            <span className="cad-menu-check">✓</span>
          ) : (
            icon ?? <span className="cad-menu-icon-spacer" />
          )}
        </span>
        <span className="cad-menu-item-label">{label}</span>
        {submenu ? (
          <span className="cad-menu-chevron" aria-hidden>
            ›
          </span>
        ) : shortcut ? (
          <span className="cad-menu-shortcut">{shortcut}</span>
        ) : (
          <span className="cad-menu-shortcut" />
        )}
      </button>
      {submenu && open ? (
        <div
          className="cad-menu-submenu"
          onMouseEnter={clearClose}
          onMouseLeave={scheduleClose}
        >
          {submenu}
        </div>
      ) : null}
    </div>
  );
}

export function MenuPanel({ children }: { children: ReactNode }) {
  return <div className="cad-menu-dropdown cad-menu-dropdown-rich">{children}</div>;
}
