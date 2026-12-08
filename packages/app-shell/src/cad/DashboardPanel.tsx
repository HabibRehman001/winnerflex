import { useMemo, useState } from "react";
import { usePerspectiveStore } from "./perspectiveStore.js";
import {
  getRecentProjects,
  type RecentProjectStub,
} from "./projectFile.js";
import { useProjectStatus } from "./projectStore.js";
import {
  KANBAN_COLUMNS,
  LOCAL_ORG_PREFS_HONESTY,
  formatOrgStampMeta,
  normalizeDashboardWidgetPrefs,
  resolveSalespersonName,
  useShellModulesStore,
  type DashboardWidgetId,
  type KanbanCard,
  type KanbanStatus,
} from "./shellModulesStore.js";

export interface DashboardKanbanCounts {
  lead: number;
  design: number;
  quote: number;
  ordered: number;
  done: number;
  total: number;
}

export interface DashboardKpis {
  recentCount: number;
  dirtyCount: number;
  lastOpenedAt: string | null;
  lastOpenedName: string | null;
  contactsCount: number;
  openQuotesCount: number;
  orderLinesCount: number;
  currentProjectName: string;
  currentDirty: boolean;
  /** Design alternatives in the open project. */
  altCount: number;
  /** Offer snapshot grand total (0 if none). */
  quoteTotal: number;
  /** Currency for quoteTotal display. */
  quoteCurrency: string;
  /** Local Kanban column card counts. */
  kanbanCounts: DashboardKanbanCounts;
}

export interface DashboardOverviewRow {
  projectId: string;
  name: string;
  fileName: string;
  savedAt: string | null;
  kanbanStatus: KanbanStatus | null;
  kanbanCardId: string | null;
  salespersonId: string | null;
  isCurrent: boolean;
  offerGrandTotal: number | null;
}

export const DASHBOARD_WIDGET_LABELS: Record<DashboardWidgetId, string> = {
  recent: "Recent projects",
  dirty: "Dirty (open)",
  lastOpened: "Last opened",
  contacts: "Contacts",
  openQuotes: "Open quotes",
  orders: "Order lines",
  altCount: "Design alts",
  quoteTotal: "Quote total",
  kanban: "Kanban columns",
};

function emptyKanbanCounts(): DashboardKanbanCounts {
  return { lead: 0, design: 0, quote: 0, ordered: 0, done: 0, total: 0 };
}

/** Aggregate Kanban column counts from local cards. */
export function countKanbanByStatus(
  cards: readonly KanbanCard[],
): DashboardKanbanCounts {
  const counts = emptyKanbanCounts();
  for (const card of cards) {
    counts[card.status] += 1;
    counts.total += 1;
  }
  return counts;
}

/** Local KPIs from project recent list + shell modules (no BI / cloud). */
export function computeDashboardKpis(args: {
  recent?: ReturnType<typeof getRecentProjects>;
  dirty: boolean;
  projectName: string;
  contactsCount: number;
  offerStatus: string;
  offerLineCount: number;
  orderLineCount: number;
  altCount?: number;
  quoteTotal?: number;
  quoteCurrency?: string;
  kanbanCards?: readonly KanbanCard[];
}): DashboardKpis {
  const recent = args.recent ?? getRecentProjects();
  const last = recent[0] ?? null;
  const openQuotes =
    args.offerLineCount > 0 &&
    (args.offerStatus === "draft" || args.offerStatus === "sent")
      ? 1
      : 0;
  return {
    recentCount: recent.length,
    dirtyCount: args.dirty ? 1 : 0,
    lastOpenedAt: last?.savedAt ?? null,
    lastOpenedName: last?.name ?? null,
    contactsCount: args.contactsCount,
    openQuotesCount: openQuotes,
    orderLinesCount: args.orderLineCount,
    currentProjectName: args.projectName,
    currentDirty: args.dirty,
    altCount: args.altCount ?? 0,
    quoteTotal: args.quoteTotal ?? 0,
    quoteCurrency: args.quoteCurrency ?? "EUR",
    kanbanCounts: countKanbanByStatus(args.kanbanCards ?? []),
  };
}

/** Join recent projects with Kanban status (+ current offer total on active). */
export function buildDashboardOverview(args: {
  recent: readonly RecentProjectStub[];
  kanbanCards: readonly KanbanCard[];
  currentProjectId: string | null;
  currentProjectName: string;
  currentFileHint: string | null;
  offerGrandTotal: number;
}): DashboardOverviewRow[] {
  const byProject = new Map<string, KanbanCard>();
  for (const card of args.kanbanCards) {
    const prev = byProject.get(card.projectId);
    if (!prev || card.updatedAt > prev.updatedAt) {
      byProject.set(card.projectId, card);
    }
  }

  const rows: DashboardOverviewRow[] = args.recent.map((r) => {
    const card = byProject.get(r.id) ?? null;
    const isCurrent = args.currentProjectId != null && r.id === args.currentProjectId;
    return {
      projectId: r.id,
      name: r.name,
      fileName: r.fileName,
      savedAt: r.savedAt,
      kanbanStatus: card?.status ?? null,
      kanbanCardId: card?.id ?? null,
      salespersonId: card?.salespersonId ?? null,
      isCurrent,
      offerGrandTotal: isCurrent ? args.offerGrandTotal : null,
    };
  });

  if (
    args.currentProjectId &&
    !rows.some((r) => r.projectId === args.currentProjectId)
  ) {
    const card = byProject.get(args.currentProjectId) ?? null;
    rows.unshift({
      projectId: args.currentProjectId,
      name: args.currentProjectName,
      fileName: args.currentFileHint ?? "",
      savedAt: null,
      kanbanStatus: card?.status ?? null,
      kanbanCardId: card?.id ?? null,
      salespersonId: card?.salespersonId ?? null,
      isCurrent: true,
      offerGrandTotal: args.offerGrandTotal,
    });
  }

  return rows;
}

function csvEscape(value: string | number | null | undefined): string {
  const s = value == null ? "" : String(value);
  if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

function money(amount: number, currency = "EUR"): string {
  try {
    return new Intl.NumberFormat(undefined, {
      style: "currency",
      currency,
      maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    return `${amount.toFixed(2)} ${currency}`;
  }
}

function statusLabel(status: KanbanStatus | null): string {
  if (!status) return "—";
  return KANBAN_COLUMNS.find((c) => c.id === status)?.label ?? status;
}

export interface SalesProjectReportInput {
  generatedAt: string;
  projectName: string;
  kpis: DashboardKpis;
  overview: readonly DashboardOverviewRow[];
  offerStatus: string;
  offerLineCount: number;
  orderStatus: string;
  contactsCount: number;
}

/** Build local sales & projects CSV (does not touch supplier order CSV pack). */
export function buildSalesProjectReportCsv(input: SalesProjectReportInput): {
  fileName: string;
  csv: string;
} {
  const { kpis, overview } = input;
  const lines: string[] = [
    "# StudioCAD local sales & projects report — not Flex Cloud / BI",
    `generatedAt,${csvEscape(input.generatedAt)}`,
    `currentProject,${csvEscape(input.projectName)}`,
    `offerStatus,${csvEscape(input.offerStatus)}`,
    `offerLines,${input.offerLineCount}`,
    `offerGrandTotal,${kpis.quoteTotal}`,
    `currency,${csvEscape(kpis.quoteCurrency)}`,
    `orderStatus,${csvEscape(input.orderStatus)}`,
    `orderLines,${kpis.orderLinesCount}`,
    `contacts,${input.contactsCount}`,
    `designAlts,${kpis.altCount}`,
    `kanbanLead,${kpis.kanbanCounts.lead}`,
    `kanbanDesign,${kpis.kanbanCounts.design}`,
    `kanbanQuote,${kpis.kanbanCounts.quote}`,
    `kanbanOrdered,${kpis.kanbanCounts.ordered}`,
    `kanbanDone,${kpis.kanbanCounts.done}`,
    "",
    "projectId,name,fileName,savedAt,kanbanStatus,salespersonId,isCurrent,offerGrandTotal",
  ];
  for (const row of overview) {
    lines.push(
      [
        csvEscape(row.projectId),
        csvEscape(row.name),
        csvEscape(row.fileName),
        csvEscape(row.savedAt),
        csvEscape(row.kanbanStatus),
        csvEscape(row.salespersonId),
        row.isCurrent ? "yes" : "no",
        row.offerGrandTotal != null ? String(row.offerGrandTotal) : "",
      ].join(","),
    );
  }
  const base =
    input.projectName
      .replace(/[^\w.-]+/g, "-")
      .replace(/-+/g, "-")
      .replace(/^-|-$/g, "") || "studiocad";
  return {
    fileName: `${base}-sales-projects.csv`,
    csv: `${lines.join("\n")}\n`,
  };
}

/** Build printable local HTML sales & projects report. */
export function buildSalesProjectReportHtml(input: SalesProjectReportInput): {
  fileName: string;
  html: string;
} {
  const { kpis, overview } = input;
  const kc = kpis.kanbanCounts;
  const rowsHtml =
    overview.length === 0
      ? `<tr><td colspan="6">No recent projects</td></tr>`
      : overview
          .map(
            (r) => `<tr${r.isCurrent ? ' class="current"' : ""}>
  <td>${escapeHtml(r.name)}${r.isCurrent ? " · current" : ""}</td>
  <td>${escapeHtml(r.fileName || "—")}</td>
  <td>${escapeHtml(r.savedAt ? new Date(r.savedAt).toLocaleString() : "—")}</td>
  <td>${escapeHtml(statusLabel(r.kanbanStatus))}</td>
  <td>${escapeHtml(r.salespersonId || "—")}</td>
  <td>${r.offerGrandTotal != null ? escapeHtml(money(r.offerGrandTotal, kpis.quoteCurrency)) : "—"}</td>
</tr>`,
          )
          .join("\n");

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8"/>
<title>Sales &amp; projects — ${escapeHtml(input.projectName)}</title>
<style>
  body{font:13px/1.4 system-ui,sans-serif;margin:1.5rem;color:#1a1a1a}
  h1{font-size:1.25rem;margin:0 0 .35rem}
  .muted{color:#666;font-size:11px;margin:0 0 1rem}
  .kpis{display:grid;grid-template-columns:repeat(auto-fill,minmax(8rem,1fr));gap:.5rem;margin:0 0 1.25rem}
  .kpi{border:1px solid #ccc;padding:.45rem .5rem}
  .kpi span{display:block;font-size:10px;text-transform:uppercase;color:#666}
  .kpi strong{font-size:1.1rem}
  table{border-collapse:collapse;width:100%;font-size:12px}
  th,td{border:1px solid #ccc;padding:.35rem .45rem;text-align:left}
  th{background:#f3f5f7}
  tr.current{background:#f0f7ff}
  @media print{body{margin:.5rem}}
</style>
</head>
<body>
  <h1>Sales &amp; projects report</h1>
  <p class="muted">Local StudioCAD dashboard · generated ${escapeHtml(new Date(input.generatedAt).toLocaleString())} · no Flex Cloud / BI</p>
  <p><strong>${escapeHtml(input.projectName)}</strong> · offer ${escapeHtml(input.offerStatus)} · order ${escapeHtml(input.orderStatus)}</p>
  <div class="kpis">
    <div class="kpi"><span>Recent</span><strong>${kpis.recentCount}</strong></div>
    <div class="kpi"><span>Contacts</span><strong>${kpis.contactsCount}</strong></div>
    <div class="kpi"><span>Open quotes</span><strong>${kpis.openQuotesCount}</strong></div>
    <div class="kpi"><span>Order lines</span><strong>${kpis.orderLinesCount}</strong></div>
    <div class="kpi"><span>Design alts</span><strong>${kpis.altCount}</strong></div>
    <div class="kpi"><span>Quote total</span><strong>${escapeHtml(money(kpis.quoteTotal, kpis.quoteCurrency))}</strong></div>
    <div class="kpi"><span>Kanban</span><strong>${kc.total}</strong><span>L${kc.lead} · D${kc.design} · Q${kc.quote} · O${kc.ordered} · ✓${kc.done}</span></div>
  </div>
  <h2 style="font-size:14px;margin:0 0 .5rem">Project overview</h2>
  <table>
    <thead><tr><th>Project</th><th>File</th><th>Last saved</th><th>Kanban</th><th>Salesperson</th><th>Offer total</th></tr></thead>
    <tbody>
${rowsHtml}
    </tbody>
  </table>
</body>
</html>
`;
  const base =
    input.projectName
      .replace(/[^\w.-]+/g, "-")
      .replace(/-+/g, "-")
      .replace(/^-|-$/g, "") || "studiocad";
  return {
    fileName: `${base}-sales-projects.html`,
    html,
  };
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function downloadText(fileName: string, text: string, mime: string) {
  const blob = new Blob([text], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  a.click();
  URL.revokeObjectURL(url);
}

/**
 * Lite sales / projects dashboard — recent designs KPIs from localStorage
 * + shell module contacts / open quote / Kanban counts. No BI graphs or Flex Cloud.
 */
export function DashboardPanel() {
  const project = useProjectStatus();
  const contacts = useShellModulesStore((s) => s.contacts);
  const offer = useShellModulesStore((s) => s.offer);
  const order = useShellModulesStore((s) => s.order);
  const kanbanCards = useShellModulesStore((s) => s.kanbanCards);
  const openModule = useShellModulesStore((s) => s.open);
  const openCrmTab = useShellModulesStore((s) => s.openCrmTab);
  const dashboardWidgets = useShellModulesStore((s) => s.dashboardWidgets);
  const setDashboardWidgetHidden = useShellModulesStore(
    (s) => s.setDashboardWidgetHidden,
  );
  const moveDashboardWidget = useShellModulesStore(
    (s) => s.moveDashboardWidget,
  );
  const resetDashboardWidgets = useShellModulesStore(
    (s) => s.resetDashboardWidgets,
  );
  const orgPrefs = useShellModulesStore((s) => s.orgPrefs);
  const openOrgPrefs = useShellModulesStore((s) => s.openOrgPrefs);
  const showToast = usePerspectiveStore((s) => s.showToast);
  const [widgetsOpen, setWidgetsOpen] = useState(false);
  const [salespersonFilter, setSalespersonFilter] = useState<string>("");
  const orgStamp = formatOrgStampMeta(orgPrefs, offer.salespersonId);

  const recent = useMemo(() => {
    // Prefer live project status recent; fall back to localStorage read.
    return project.recent.length > 0 ? project.recent : getRecentProjects();
  }, [project.recent]);

  const projectName =
    project.description ||
    project.header?.name ||
    project.fileHint ||
    "Untitled";

  const quoteTotal =
    offer.snapshotGrandTotal > 0
      ? offer.snapshotGrandTotal
      : offer.snapshotSubtotal;

  const kpis = useMemo(
    () =>
      computeDashboardKpis({
        recent,
        dirty: project.dirty,
        projectName,
        contactsCount: contacts.length,
        offerStatus: offer.status,
        offerLineCount: offer.snapshotLines.length,
        orderLineCount: order.lines.length,
        altCount: project.alternatives.length,
        quoteTotal,
        quoteCurrency: offer.currencyCode || "EUR",
        kanbanCards,
      }),
    [
      recent,
      project.dirty,
      projectName,
      project.alternatives.length,
      contacts.length,
      offer.status,
      offer.snapshotLines.length,
      offer.currencyCode,
      order.lines.length,
      quoteTotal,
      kanbanCards,
    ],
  );

  const overview = useMemo(
    () =>
      buildDashboardOverview({
        recent,
        kanbanCards,
        currentProjectId: project.projectId,
        currentProjectName: projectName,
        currentFileHint: project.fileHint,
        offerGrandTotal: quoteTotal,
      }),
    [
      recent,
      kanbanCards,
      project.projectId,
      projectName,
      project.fileHint,
      quoteTotal,
    ],
  );

  const widgetPrefs = useMemo(
    () => normalizeDashboardWidgetPrefs(dashboardWidgets),
    [dashboardWidgets],
  );

  const visibleWidgets = useMemo(() => {
    const hidden = new Set(widgetPrefs.hidden);
    return widgetPrefs.order.filter((id) => !hidden.has(id));
  }, [widgetPrefs]);

  const filteredOverview = useMemo(() => {
    if (!salespersonFilter) return overview;
    return overview.filter((row) => row.salespersonId === salespersonFilter);
  }, [overview, salespersonFilter]);

  const reportInput = (): SalesProjectReportInput => ({
    generatedAt: new Date().toISOString(),
    projectName,
    kpis,
    overview,
    offerStatus: offer.status,
    offerLineCount: offer.snapshotLines.length,
    orderStatus: order.status,
    contactsCount: contacts.length,
  });

  const exportCsv = () => {
    const { fileName, csv } = buildSalesProjectReportCsv(reportInput());
    downloadText(fileName, csv, "text/csv;charset=utf-8");
    showToast(`Sales report CSV: ${fileName}`);
  };

  const exportHtml = () => {
    const { fileName, html } = buildSalesProjectReportHtml(reportInput());
    downloadText(fileName, html, "text/html;charset=utf-8");
    showToast(`Sales report HTML: ${fileName}`);
  };

  const focusOverviewRow = (row: DashboardOverviewRow) => {
    openCrmTab("board");
    const status = statusLabel(row.kanbanStatus);
    showToast(
      row.isCurrent
        ? `Current project · Kanban ${status} · ${row.name}`
        : `Project overview · Kanban ${status} · ${row.name} (open CRM board)`,
    );
  };

  const renderWidget = (id: DashboardWidgetId) => {
    switch (id) {
      case "recent":
        return (
          <div className="dash-kpi" id="dash-kpi-recent" key={id}>
            <span className="dash-kpi-label">Recent projects</span>
            <strong className="dash-kpi-value">{kpis.recentCount}</strong>
          </div>
        );
      case "dirty":
        return (
          <div className="dash-kpi" id="dash-kpi-dirty" key={id}>
            <span className="dash-kpi-label">Dirty (open)</span>
            <strong className="dash-kpi-value">
              {kpis.dirtyCount}
              {kpis.currentDirty ? " · *" : ""}
            </strong>
          </div>
        );
      case "lastOpened":
        return (
          <div className="dash-kpi" id="dash-kpi-last-opened" key={id}>
            <span className="dash-kpi-label">Last opened</span>
            <strong className="dash-kpi-value dash-kpi-value--sm">
              {kpis.lastOpenedName ? kpis.lastOpenedName : "—"}
            </strong>
            <span className="dash-kpi-sub">
              {kpis.lastOpenedAt
                ? new Date(kpis.lastOpenedAt).toLocaleString()
                : "No recent saves"}
            </span>
          </div>
        );
      case "contacts":
        return (
          <div className="dash-kpi" id="dash-kpi-contacts" key={id}>
            <span className="dash-kpi-label">Contacts</span>
            <strong className="dash-kpi-value">{kpis.contactsCount}</strong>
          </div>
        );
      case "openQuotes":
        return (
          <div className="dash-kpi" id="dash-kpi-quotes" key={id}>
            <span className="dash-kpi-label">Open quotes</span>
            <strong className="dash-kpi-value">{kpis.openQuotesCount}</strong>
            <span className="dash-kpi-sub">
              Offer {offer.status}
              {offer.snapshotLines.length
                ? ` · ${offer.snapshotLines.length} lines`
                : ""}
            </span>
          </div>
        );
      case "orders":
        return (
          <div className="dash-kpi" id="dash-kpi-orders" key={id}>
            <span className="dash-kpi-label">Order lines</span>
            <strong className="dash-kpi-value">{kpis.orderLinesCount}</strong>
          </div>
        );
      case "altCount":
        return (
          <div className="dash-kpi" id="dash-kpi-alts" key={id}>
            <span className="dash-kpi-label">Design alts</span>
            <strong className="dash-kpi-value">{kpis.altCount}</strong>
            <span className="dash-kpi-sub">Open project alternatives</span>
          </div>
        );
      case "quoteTotal":
        return (
          <div className="dash-kpi" id="dash-kpi-quote-total" key={id}>
            <span className="dash-kpi-label">Quote total</span>
            <strong className="dash-kpi-value dash-kpi-value--sm">
              {money(kpis.quoteTotal, kpis.quoteCurrency)}
            </strong>
            <span className="dash-kpi-sub">
              {offer.snapshotAt
                ? `Snapshot ${new Date(offer.snapshotAt).toLocaleDateString()}`
                : "No offer snapshot yet"}
            </span>
          </div>
        );
      case "kanban":
        return (
          <div className="dash-kpi" id="dash-kpi-kanban" key={id}>
            <span className="dash-kpi-label">Kanban columns</span>
            <strong className="dash-kpi-value">{kpis.kanbanCounts.total}</strong>
            <span className="dash-kpi-sub" id="dash-kpi-kanban-breakdown">
              L{kpis.kanbanCounts.lead} · D{kpis.kanbanCounts.design} · Q
              {kpis.kanbanCounts.quote} · O{kpis.kanbanCounts.ordered} · ✓
              {kpis.kanbanCounts.done}
            </span>
          </div>
        );
      default:
        return null;
    }
  };

  return (
    <div
      className="shell-mod-panel shell-mod-dashboard"
      id="shell-module-dashboard"
      aria-label="Dashboard lite"
    >
      <header className="shell-mod-head">
        <h3>Dashboard</h3>
        <p>
          Local KPIs · sales report · no cloud / BI graphs
          {orgStamp ? ` · ${orgStamp}` : ""}
        </p>
        <p className="cad-dialog-note" id="dash-org-honesty">
          {LOCAL_ORG_PREFS_HONESTY}
        </p>
      </header>

      <div className="shell-mod-row" id="dash-org-bar">
        <div className="shell-mod-meta" id="dash-org-meta">
          <div>
            Org: {orgPrefs.orgName.trim() || "—"}
            {orgPrefs.shopCode.trim()
              ? ` · Shop ${orgPrefs.shopCode.trim()}`
              : ""}
          </div>
          <div>
            Offer sales:{" "}
            {resolveSalespersonName(orgPrefs, offer.salespersonId) || "—"}
          </div>
        </div>
        <label className="cad-field" htmlFor="dash-filter-salesperson">
          <span>Filter by salesperson</span>
          <select
            id="dash-filter-salesperson"
            value={salespersonFilter}
            onChange={(e) => setSalespersonFilter(e.target.value)}
          >
            <option value="">All</option>
            {orgPrefs.salespeople.map((sp) => (
              <option key={sp.id} value={sp.id}>
                {sp.name}
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          id="btn-dash-open-org-prefs"
          className="cad-dialog-btn ghost"
          onClick={() => openOrgPrefs()}
        >
          Shop prefs…
        </button>
      </div>

      <div className="dash-kpi-grid" id="dash-kpi-grid">
        {visibleWidgets.map((id) => renderWidget(id))}
      </div>

      <section className="dash-section" id="dash-widget-prefs">
        <div className="dash-section-head">
          <h4>KPI widgets</h4>
          <button
            type="button"
            id="btn-dash-toggle-widgets"
            className="cad-dialog-btn ghost"
            onClick={() => setWidgetsOpen((v) => !v)}
          >
            {widgetsOpen ? "Hide layout" : "Configure"}
          </button>
        </div>
        {widgetsOpen ? (
          <ul className="dash-widget-list" id="dash-widget-list">
            {widgetPrefs.order.map((id, index) => {
              const hidden = widgetPrefs.hidden.includes(id);
              return (
                <li key={id} id={`dash-widget-row-${id}`} className="dash-widget-row">
                  <label className="dash-widget-toggle">
                    <input
                      type="checkbox"
                      id={`chk-dash-widget-${id}`}
                      checked={!hidden}
                      onChange={(e) =>
                        setDashboardWidgetHidden(id, !e.target.checked)
                      }
                    />
                    {DASHBOARD_WIDGET_LABELS[id]}
                  </label>
                  <span className="dash-widget-move">
                    <button
                      type="button"
                      id={`btn-dash-widget-up-${id}`}
                      className="cad-dialog-btn ghost"
                      disabled={index === 0}
                      onClick={() => moveDashboardWidget(id, -1)}
                      aria-label={`Move ${DASHBOARD_WIDGET_LABELS[id]} up`}
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      id={`btn-dash-widget-down-${id}`}
                      className="cad-dialog-btn ghost"
                      disabled={index === widgetPrefs.order.length - 1}
                      onClick={() => moveDashboardWidget(id, 1)}
                      aria-label={`Move ${DASHBOARD_WIDGET_LABELS[id]} down`}
                    >
                      ↓
                    </button>
                  </span>
                </li>
              );
            })}
          </ul>
        ) : null}
        {widgetsOpen ? (
          <button
            type="button"
            id="btn-dash-reset-widgets"
            className="cad-dialog-btn ghost"
            onClick={() => {
              resetDashboardWidgets();
              showToast("Dashboard widgets reset");
            }}
          >
            Reset widgets
          </button>
        ) : null}
      </section>

      <section className="dash-section" id="dash-current-project">
        <h4>Current project</h4>
        <p>
          <strong>{kpis.currentProjectName}</strong>
          {kpis.currentDirty ? " · unsaved changes" : " · clean"}
          {kpis.altCount > 0 ? ` · ${kpis.altCount} designs` : ""}
          {kpis.quoteTotal > 0
            ? ` · ${money(kpis.quoteTotal, kpis.quoteCurrency)}`
            : ""}
        </p>
      </section>

      <section className="dash-section" id="dash-project-overview">
        <h4>Project overview</h4>
        {filteredOverview.length === 0 ? (
          <p className="cad-muted">
            {overview.length === 0
              ? "No recent projects yet — Save to populate. Kanban status comes from CRM board."
              : "No projects match this salesperson filter."}
          </p>
        ) : (
          <ul className="shell-mod-list dash-overview-ul" id="dash-overview-list">
            {filteredOverview.map((row) => (
              <li key={row.projectId} id={`dash-overview-${row.projectId}`}>
                <button
                  type="button"
                  className="dash-overview-btn"
                  id={`btn-dash-overview-${row.projectId}`}
                  onClick={() => focusOverviewRow(row)}
                >
                  <div className="dash-recent-row">
                    <strong title={row.fileName}>
                      {row.name}
                      {row.isCurrent ? " · current" : ""}
                    </strong>
                    <span>{statusLabel(row.kanbanStatus)}</span>
                  </div>
                  <span className="dash-kpi-sub">
                    {row.savedAt
                      ? new Date(row.savedAt).toLocaleString()
                      : "Not in recent saves"}
                    {row.fileName ? ` · ${row.fileName}` : ""}
                    {row.offerGrandTotal != null && row.offerGrandTotal > 0
                      ? ` · ${money(row.offerGrandTotal, kpis.quoteCurrency)}`
                      : ""}
                    {row.salespersonId
                      ? ` · Sales: ${
                          resolveSalespersonName(
                            orgPrefs,
                            row.salespersonId,
                          ) || row.salespersonId
                        }`
                      : ""}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="dash-section" id="dash-recent-list">
        <h4>Recent designs</h4>
        {recent.length === 0 ? (
          <p className="cad-muted">No recent projects yet — Save to populate.</p>
        ) : (
          <ul className="shell-mod-list dash-recent-ul">
            {recent.map((r) => (
              <li key={r.id} id={`dash-recent-${r.id}`}>
                <div className="dash-recent-row">
                  <strong title={r.fileName}>{r.name}</strong>
                  <span>{new Date(r.savedAt).toLocaleString()}</span>
                </div>
                <span className="dash-kpi-sub">{r.fileName}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <div className="shell-mod-actions" id="dash-report-actions">
        <button
          type="button"
          id="btn-dash-export-sales-csv"
          className="cad-dialog-btn ghost"
          onClick={exportCsv}
          title="Local sales & projects CSV from dashboard KPIs"
        >
          Sales report CSV
        </button>
        <button
          type="button"
          id="btn-dash-export-sales-html"
          className="cad-dialog-btn ghost"
          onClick={exportHtml}
          title="Printable local HTML sales & projects report"
        >
          Sales report HTML
        </button>
        <button
          type="button"
          id="btn-dash-open-offer"
          className="cad-dialog-btn ghost"
          onClick={() => openModule("offer")}
        >
          Open Offer
        </button>
        <button
          type="button"
          id="btn-dash-open-ordering"
          className="cad-dialog-btn ghost"
          onClick={() => openModule("ordering")}
        >
          Open Ordering
        </button>
        <button
          type="button"
          id="btn-dash-open-crm"
          className="cad-dialog-btn ghost"
          onClick={() => openModule("crm")}
        >
          Open CRM
        </button>
      </div>
    </div>
  );
}
