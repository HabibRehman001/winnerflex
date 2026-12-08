import { useEffect, type ReactNode } from "react";
import { CrmPanel } from "./CrmPanel.js";
import { DashboardPanel } from "./DashboardPanel.js";
import { OfferPanel } from "./OfferPanel.js";
import { OrderingPanel } from "./OrderingPanel.js";
import {
  SHELL_MODULE_LABELS,
  useShellModulesStore,
  type ShellModuleId,
} from "./shellModulesStore.js";
import { SurveyPanel } from "./SurveyPanel.js";

function ModuleDialog({
  id,
  title,
  onClose,
  children,
}: {
  id: string;
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div
      className="cad-dialog-backdrop shell-mod-backdrop"
      role="presentation"
      onClick={onClose}
    >
      <div
        className="cad-dialog shell-mod-dialog"
        id={id}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="cad-dialog-titlebar">
          <span>{title}</span>
          <button
            type="button"
            className="cad-dialog-x"
            id={`${id}-close`}
            onClick={onClose}
          >
            ×
          </button>
        </div>
        <div className="cad-dialog-body shell-mod-dialog-body">{children}</div>
      </div>
    </div>
  );
}

function panelFor(id: ShellModuleId) {
  switch (id) {
    case "dashboard":
      return <DashboardPanel />;
    case "offer":
      return <OfferPanel />;
    case "ordering":
      return <OrderingPanel />;
    case "crm":
      return <CrmPanel />;
    case "survey":
      return <SurveyPanel />;
  }
}

/**
 * Host for Window / Additional modules panels
 * (Dashboard, Offer, Ordering, CRM, Survey).
 */
export function ShellModuleHost() {
  const openModule = useShellModulesStore((s) => s.openModule);
  const close = useShellModulesStore((s) => s.close);

  if (!openModule) return null;

  return (
    <ModuleDialog
      id={`shell-module-dialog-${openModule}`}
      title={SHELL_MODULE_LABELS[openModule]}
      onClose={close}
    >
      {panelFor(openModule)}
    </ModuleDialog>
  );
}
