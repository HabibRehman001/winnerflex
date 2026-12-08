import { useMemo, useState } from "react";
import { CATALOG_SUPPLIER } from "./catalogBrowserData.js";
import {
  exportDeliveryChecklistPack,
  printDeliveryChecklistPack,
} from "./exportCad.js";
import {
  buildQuoteLinesFromScene,
  buildSupplierOrderLinesFromOrder,
  exportSupplierOrderCsvPack,
  formatCatalogListPrice,
  printAndExportSalesOrderPack,
  type SalesOrderPrintInput,
} from "./quoteModel.js";
import { useProjectStatus } from "./projectStore.js";
import { useCadScene } from "./sceneStore.js";
import {
  DELIVERY_CHECK_CATEGORIES,
  DELIVERY_CHECK_CATEGORY_LABELS,
  DELIVERY_CHECKLIST_HONESTY,
  formatOrgStampMeta,
  resolveSalespersonName,
  useShellModulesStore,
  type OrderStatus,
} from "./shellModulesStore.js";
import { usePerspectiveStore } from "./perspectiveStore.js";

const ORDER_STATUSES: OrderStatus[] = [
  "draft",
  "accepted",
  "sent",
  "confirmed",
  "ordered",
  "partial",
  "shipped",
  "cancelled",
];

const LINE_STATUSES: OrderStatus[] = [
  "draft",
  "accepted",
  "sent",
  "confirmed",
  "ordered",
  "shipped",
  "cancelled",
];

/**
 * Ordering module — lines seeded from Offer quote snapshot, per-line + header
 * status, sales-order accept/print pack (Wave 8), and local supplier order CSV
 * pack export (Wave 5, no EANCOM).
 */
export function OrderingPanel() {
  const scene = useCadScene();
  const project = useProjectStatus();
  const order = useShellModulesStore((s) => s.order);
  const offer = useShellModulesStore((s) => s.offer);
  const setOrderStatus = useShellModulesStore((s) => s.setOrderStatus);
  const setOrderLineStatus = useShellModulesStore((s) => s.setOrderLineStatus);
  const createOrderFromOffer = useShellModulesStore((s) => s.createOrderFromOffer);
  const acceptOrder = useShellModulesStore((s) => s.acceptOrder);
  const setOrderAcceptanceNote = useShellModulesStore(
    (s) => s.setOrderAcceptanceNote,
  );
  const openOffer = useShellModulesStore((s) => s.open);
  const getOfferPricingState = useShellModulesStore(
    (s) => s.getOfferPricingState,
  );
  const orgPrefs = useShellModulesStore((s) => s.orgPrefs);
  const setOrderSalespersonId = useShellModulesStore(
    (s) => s.setOrderSalespersonId,
  );
  const openOrgPrefs = useShellModulesStore((s) => s.openOrgPrefs);
  const deliveryChecklist = useShellModulesStore((s) => s.deliveryChecklist);
  const toggleDeliveryCheck = useShellModulesStore((s) => s.toggleDeliveryCheck);
  const setDeliveryCheckNotes = useShellModulesStore(
    (s) => s.setDeliveryCheckNotes,
  );
  const setDeliveryChecklistNotes = useShellModulesStore(
    (s) => s.setDeliveryChecklistNotes,
  );
  const resetDeliveryChecklist = useShellModulesStore(
    (s) => s.resetDeliveryChecklist,
  );
  const showToast = usePerspectiveStore((s) => s.showToast);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const orderOrgStamp = formatOrgStampMeta(orgPrefs, order.salespersonId);
  const deliveryDone = deliveryChecklist.items.filter((i) => i.done).length;
  const orderSalesLabel = resolveSalespersonName(
    orgPrefs,
    order.salespersonId,
  );

  const lineTotal = order.lines.reduce(
    (sum, l) => sum + l.qty * l.unitPrice,
    0,
  );

  const optionsByCode = useMemo(() => {
    const pricing = getOfferPricingState();
    const quoteLines =
      offer.snapshotLines.length > 0
        ? offer.snapshotLines
        : buildQuoteLinesFromScene(
            scene.objects,
            pricing,
            scene.wallFeatures ?? [],
          );
    const map: Record<string, string> = {};
    for (const line of quoteLines) {
      const opts =
        line.optionCodes && line.optionCodes.length > 0
          ? line.optionCodes.join(";")
          : "";
      if (opts) map[line.code] = opts;
      else if (line.notes) map[line.code] = line.notes;
    }
    return map;
  }, [offer.snapshotLines, scene.objects, scene.wallFeatures, getOfferPricingState]);

  const salesOrderInput = useMemo((): SalesOrderPrintInput => {
    const customer = order.customerSnapshot ?? offer.customer;
    return {
      id: order.id,
      status: order.status,
      lines: order.lines,
      createdAt: order.createdAt,
      updatedAt: order.updatedAt,
      acceptedAt: order.acceptedAt,
      sentAt: order.sentAt,
      acceptanceNote: order.acceptanceNote,
      sourceOfferSnapshotAt: order.sourceOfferSnapshotAt,
      customer: {
        name: customer.name,
        email: customer.email,
        phone: customer.phone,
        address: customer.address,
        company: customer.company,
      },
      optionsByCode,
      projectName: scene.projectName || "studiocad-order",
      currencyCode: offer.currencyCode || "EUR",
      statusHistory: order.statusHistory,
      orgMeta: {
        orgName: orgPrefs.orgName,
        shopCode: orgPrefs.shopCode,
        salespersonName: orderSalesLabel,
        salespersonId: order.salespersonId,
      },
    };
  }, [
    order,
    offer.customer,
    offer.currencyCode,
    optionsByCode,
    scene.projectName,
    orgPrefs.orgName,
    orgPrefs.shopCode,
    orderSalesLabel,
  ]);

  const toggleLine = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleAll = () => {
    if (
      selectedIds.size > 0 &&
      selectedIds.size === order.lines.length
    ) {
      setSelectedIds(new Set());
      return;
    }
    setSelectedIds(new Set(order.lines.map((l) => l.id)));
  };

  const onExportCsvPack = () => {
    if (order.lines.length === 0) {
      showToast("No order lines to export");
      return;
    }
    const packLines = buildSupplierOrderLinesFromOrder(order.lines, {
      optionsByCode,
      supplier: CATALOG_SUPPLIER,
      selectedIds,
    });
    if (packLines.length === 0) {
      showToast("No selected lines — select rows or leave none selected for all");
      return;
    }
    const names = exportSupplierOrderCsvPack(
      packLines,
      scene.projectName || "studiocad-order",
    );
    showToast(`Order CSV pack: ${names.join(" · ")}`);
  };

  const onAcceptOrder = () => {
    if (order.lines.length === 0) {
      showToast("No order lines to accept");
      return;
    }
    if (offer.status !== "accepted" && !order.acceptedAt) {
      showToast("Tip: mark Offer as accepted for a clean quote → order trail");
    }
    const ok = acceptOrder({
      note: order.acceptanceNote || undefined,
      projectId: project.projectId,
      projectName: scene.projectName || project.header?.name || undefined,
      fileName: project.fileHint ?? undefined,
    });
    if (!ok) {
      showToast("Could not accept order");
      return;
    }
    const names = printAndExportSalesOrderPack({
      ...salesOrderInput,
      status: "accepted",
      acceptedAt: new Date().toISOString(),
      lines: order.lines.map((l) =>
        l.status === "cancelled" ? l : { ...l, status: "accepted" },
      ),
      statusHistory: [
        ...(order.statusHistory ?? []),
        {
          status: "accepted",
          at: new Date().toISOString(),
          note: order.acceptanceNote || "Sales order accepted",
        },
      ],
    });
    showToast(
      `Sales order accepted · print + CSV: ${names.join(" · ")} · Kanban → Ordered`,
    );
  };

  const onPrintSalesPack = () => {
    if (order.lines.length === 0) {
      showToast("No order lines to print");
      return;
    }
    const names = printAndExportSalesOrderPack(salesOrderInput);
    showToast(`Sales-order pack: ${names.join(" · ")}`);
  };

  const recentAudit = (order.statusHistory ?? []).slice(-4).reverse();

  return (
    <div
      className="shell-mod-panel shell-mod-ordering"
      id="shell-module-ordering"
      aria-label="Ordering module"
    >
      <header className="shell-mod-head">
        <h3>Ordering</h3>
        <p>
          Accept → sales-order print/CSV · supplier CSV pack · statuses (local,
          no EANCOM)
          {orderOrgStamp ? ` · ${orderOrgStamp}` : ""}
        </p>
      </header>

      <div className="shell-mod-row">
        <label className="cad-field" htmlFor="order-header-status">
          <span>Order status</span>
          <select
            id="order-header-status"
            value={order.status}
            onChange={(e) => {
              const next = e.target.value as OrderStatus;
              setOrderStatus(next);
              if (
                next === "accepted" ||
                next === "sent" ||
                next === "ordered" ||
                next === "confirmed"
              ) {
                showToast(`Order → ${next} (audited)`);
              }
            }}
          >
            {ORDER_STATUSES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </label>
        <label className="cad-field" htmlFor="order-salesperson">
          <span>Salesperson</span>
          <select
            id="order-salesperson"
            value={order.salespersonId ?? ""}
            onChange={(e) =>
              setOrderSalespersonId(e.target.value || null)
            }
          >
            <option value="">—</option>
            {orgPrefs.salespeople.map((sp) => (
              <option key={sp.id} value={sp.id}>
                {sp.name}
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          id="btn-order-open-org-prefs"
          className="cad-dialog-btn ghost"
          onClick={() => openOrgPrefs()}
        >
          Shop prefs…
        </button>
        <div className="shell-mod-meta" id="order-meta">
          <div>Id: {order.id}</div>
          <div id="order-org-stamp">
            Org: {orgPrefs.orgName.trim() || "—"}
            {orgPrefs.shopCode.trim()
              ? ` · Shop ${orgPrefs.shopCode.trim()}`
              : ""}
          </div>
          <div id="order-sales-stamp">
            Sales: {orderSalesLabel || "—"}
          </div>
          <div>
            Source snapshot:{" "}
            {order.sourceOfferSnapshotAt
              ? new Date(order.sourceOfferSnapshotAt).toLocaleString()
              : "—"}
          </div>
          <div id="order-accepted-at">
            Accepted:{" "}
            {order.acceptedAt
              ? new Date(order.acceptedAt).toLocaleString()
              : "—"}
          </div>
          <div id="order-sent-at">
            Sent:{" "}
            {order.sentAt ? new Date(order.sentAt).toLocaleString() : "—"}
          </div>
        </div>
      </div>

      <label className="cad-field" htmlFor="order-acceptance-note">
        <span>Acceptance note</span>
        <input
          id="order-acceptance-note"
          type="text"
          value={order.acceptanceNote ?? ""}
          placeholder="Optional note stored with acceptance"
          onChange={(e) => setOrderAcceptanceNote(e.target.value)}
        />
      </label>

      <div className="shell-mod-actions">
        <button
          type="button"
          id="btn-order-refresh-from-offer"
          className="cad-dialog-btn"
          disabled={offer.snapshotLines.length === 0}
          onClick={() => {
            const ok = createOrderFromOffer({
              projectId: project.projectId,
              requireAcceptedOffer: false,
            });
            showToast(
              ok
                ? offer.status === "accepted"
                  ? "Order rebuilt from accepted quote"
                  : "Order rebuilt from offer snapshot"
                : "Capture an Offer snapshot first",
            );
          }}
        >
          Rebuild from offer snapshot
        </button>
        <button
          type="button"
          id="btn-order-accept"
          className="cad-dialog-btn"
          disabled={order.lines.length === 0}
          title="Accept sales order, sync Kanban, print HTML + download CSV"
          onClick={onAcceptOrder}
        >
          Accept order → print pack
        </button>
        <button
          type="button"
          id="btn-order-print-sales-pack"
          className="cad-dialog-btn"
          disabled={order.lines.length === 0}
          onClick={onPrintSalesPack}
        >
          Print sales-order pack
        </button>
        <button
          type="button"
          id="btn-order-export-csv-pack"
          className="cad-dialog-btn"
          disabled={order.lines.length === 0}
          title="Wave 5 supplier CSV pack (codes/qty/options) — unchanged"
          onClick={onExportCsvPack}
        >
          Export supplier CSV pack
        </button>
        <button
          type="button"
          id="btn-order-open-offer"
          className="cad-dialog-btn ghost"
          onClick={() => openOffer("offer")}
        >
          Open Offer
        </button>
      </div>

      {recentAudit.length > 0 ? (
        <ul className="shell-mod-audit" id="order-status-audit">
          {recentAudit.map((h, i) => (
            <li key={`${h.at}-${h.status}-${i}`}>
              <code>{h.status}</code> · {new Date(h.at).toLocaleString()}
              {h.note ? ` — ${h.note}` : ""}
            </li>
          ))}
        </ul>
      ) : null}

      <div className="shell-mod-scroll">
        {order.lines.length === 0 ? (
          <p className="cad-muted" id="order-empty">
            No order lines — accept an Offer, capture a snapshot, then Create
            order / Rebuild.
          </p>
        ) : (
          <table className="shell-mod-table" id="order-lines-table">
            <thead>
              <tr>
                <th>
                  <input
                    type="checkbox"
                    id="order-select-all"
                    aria-label="Select all order lines"
                    checked={
                      order.lines.length > 0 &&
                      selectedIds.size === order.lines.length
                    }
                    onChange={toggleAll}
                  />
                </th>
                <th>Code</th>
                <th>Desc</th>
                <th>Qty</th>
                <th>Options</th>
                <th>Unit</th>
                <th>Line</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {order.lines.map((line) => (
                <tr key={line.id} id={`order-line-${line.id}`}>
                  <td>
                    <input
                      type="checkbox"
                      id={`order-select-${line.id}`}
                      aria-label={`Select ${line.code}`}
                      checked={selectedIds.has(line.id)}
                      onChange={() => toggleLine(line.id)}
                    />
                  </td>
                  <td>{line.code}</td>
                  <td title={line.description}>{line.description}</td>
                  <td>{line.qty}</td>
                  <td
                    className="order-opts-cell"
                    title={optionsByCode[line.code] || ""}
                  >
                    {optionsByCode[line.code] || "—"}
                  </td>
                  <td>{formatCatalogListPrice(line.unitPrice)}</td>
                  <td>{formatCatalogListPrice(line.qty * line.unitPrice)}</td>
                  <td>
                    <select
                      id={`order-line-status-${line.id}`}
                      aria-label={`Status for ${line.code}`}
                      value={line.status}
                      onChange={(e) =>
                        setOrderLineStatus(
                          line.id,
                          e.target.value as OrderStatus,
                        )
                      }
                    >
                      {LINE_STATUSES.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <dl className="shell-mod-totals" id="order-totals">
        <div>
          <dt>Lines</dt>
          <dd>{order.lines.length}</dd>
        </div>
        <div>
          <dt>Selected</dt>
          <dd>{selectedIds.size || "all"}</dd>
        </div>
        <div className="is-grand">
          <dt>Order total</dt>
          <dd>{formatCatalogListPrice(lineTotal)}</dd>
        </div>
      </dl>
      <p className="cad-dialog-note" id="order-honesty">
        Local sales-order + supplier CSV only — no EANCOM / EDI.
      </p>

      <section
        className="shell-mod-delivery-check"
        id="order-delivery-checklist"
        aria-label="Delivery install checklist"
      >
        <header className="shell-mod-att-head">
          <h4>Delivery / install checklist</h4>
          <p id="order-delivery-progress">
            {deliveryDone}/{deliveryChecklist.items.length} complete · saved
            with project
          </p>
        </header>

        <div className="shell-mod-actions" id="order-delivery-actions">
          <button
            type="button"
            id="btn-order-delivery-print"
            className="cad-dialog-btn"
            onClick={() => {
              printDeliveryChecklistPack(scene);
              showToast(`Checklist print · ${DELIVERY_CHECKLIST_HONESTY}`);
            }}
          >
            Print checklist pack…
          </button>
          <button
            type="button"
            id="btn-order-delivery-html"
            className="cad-dialog-btn"
            onClick={() => {
              const name = exportDeliveryChecklistPack(scene);
              showToast(`Downloaded ${name}`);
            }}
          >
            Download checklist HTML
          </button>
          <button
            type="button"
            id="btn-order-delivery-reset"
            className="cad-dialog-btn ghost"
            onClick={() => {
              if (
                !window.confirm(
                  "Reset delivery checklist ticks and notes?",
                )
              ) {
                return;
              }
              resetDeliveryChecklist();
              showToast("Delivery checklist reset");
            }}
          >
            Reset…
          </button>
        </div>

        {DELIVERY_CHECK_CATEGORIES.map((cat) => {
          const items = deliveryChecklist.items.filter(
            (i) => i.category === cat,
          );
          if (items.length === 0) return null;
          return (
            <div
              key={cat}
              className="shell-mod-dlv-cat"
              id={`order-delivery-cat-${cat}`}
            >
              <h5 id={`order-delivery-cat-label-${cat}`}>
                {DELIVERY_CHECK_CATEGORY_LABELS[cat]}
              </h5>
              <ul
                className="shell-mod-check-list"
                id={`order-delivery-list-${cat}`}
              >
                {items.map((item) => (
                  <li key={item.id} id={`order-delivery-item-${item.id}`}>
                    <label className="shell-mod-check">
                      <input
                        type="checkbox"
                        checked={item.done}
                        onChange={() => toggleDeliveryCheck(item.id)}
                        id={`order-delivery-check-${item.id}`}
                      />
                      <span>{item.label}</span>
                    </label>
                    <input
                      type="text"
                      placeholder="notes"
                      aria-label={`${item.label} notes`}
                      id={`order-delivery-notes-${item.id}`}
                      value={item.notes}
                      onChange={(e) =>
                        setDeliveryCheckNotes(item.id, e.target.value)
                      }
                    />
                  </li>
                ))}
              </ul>
            </div>
          );
        })}

        <label className="cad-field" htmlFor="order-delivery-pack-notes">
          <span>Pack notes</span>
          <textarea
            id="order-delivery-pack-notes"
            rows={2}
            value={deliveryChecklist.notes}
            onChange={(e) => setDeliveryChecklistNotes(e.target.value)}
          />
        </label>
        <p className="cad-dialog-note" id="order-delivery-honesty">
          {DELIVERY_CHECKLIST_HONESTY}
        </p>
      </section>
    </div>
  );
}
