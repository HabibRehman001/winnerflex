import { useMemo, useState } from "react";
import { ProjectAttachmentsSection } from "./ProjectAttachments.js";
import { ProjectNotesPanel } from "./ProjectNotesPanel.js";
import {
  copyCurrentProjectDownload,
  restoreFromLocalTrash,
  softDeleteLocalProject,
  useProjectStatus,
} from "./projectStore.js";
import {
  KANBAN_COLUMNS,
  LOCAL_ORG_PREFS_HONESTY,
  resolveSalespersonName,
  useShellModulesStore,
  type KanbanCard,
  type KanbanStatus,
  type OrgSalesperson,
} from "./shellModulesStore.js";

const LOCAL_HONESTY =
  "Local only — browser localStorage. Not Flex Cloud / multi-tenant CRM.";

/**
 * CRM module — contacts + local Kanban board + trash restore.
 * Soft-delete / copy project live here; Wave-4 alternatives stay in-file.
 */
export function CrmPanel() {
  const crmTab = useShellModulesStore((s) => s.crmTab);
  const setCrmTab = useShellModulesStore((s) => s.setCrmTab);
  const contacts = useShellModulesStore((s) => s.contacts);
  const addContact = useShellModulesStore((s) => s.addContact);
  const updateContact = useShellModulesStore((s) => s.updateContact);
  const removeContact = useShellModulesStore((s) => s.removeContact);
  const kanbanCards = useShellModulesStore((s) => s.kanbanCards);
  const setKanbanStatus = useShellModulesStore((s) => s.setKanbanStatus);
  const updateKanbanCard = useShellModulesStore((s) => s.updateKanbanCard);
  const upsertKanbanCard = useShellModulesStore((s) => s.upsertKanbanCard);
  const trash = useShellModulesStore((s) => s.trash);
  const purgeTrashEntry = useShellModulesStore((s) => s.purgeTrashEntry);
  const emptyTrash = useShellModulesStore((s) => s.emptyTrash);
  const orgPrefs = useShellModulesStore((s) => s.orgPrefs);
  const openOrgPrefs = useShellModulesStore((s) => s.openOrgPrefs);
  const projectStatus = useProjectStatus();

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState("");
  const [dragCardId, setDragCardId] = useState<string | null>(null);

  const selected = contacts.find((c) => c.id === selectedId) ?? null;

  const onAdd = () => {
    addContact({ name: draftName.trim() || "New contact" });
    setDraftName("");
  };

  const ensureCurrentOnBoard = () => {
    if (!projectStatus.projectId) return;
    upsertKanbanCard({
      projectId: projectStatus.projectId,
      name:
        projectStatus.description ||
        projectStatus.header?.name ||
        "Untitled project",
      fileName: projectStatus.fileHint ?? "",
      status: "design",
    });
  };

  return (
    <div
      className="shell-mod-panel shell-mod-crm"
      id="shell-module-crm"
      aria-label="CRM module"
    >
      <header className="shell-mod-head">
        <h3>CRM</h3>
        <p>
          Contacts · notes · local Kanban · trash — {LOCAL_HONESTY}
        </p>
      </header>

      <div className="shell-mod-crm-tabs" role="tablist" aria-label="CRM sections">
        {(
          [
            ["contacts", "Contacts"],
            ["notes", "Notes"],
            ["board", "Project board"],
            ["shop", "Shop prefs"],
            ["trash", "Trash"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            id={`crm-tab-${id}`}
            aria-selected={crmTab === id}
            className={
              crmTab === id
                ? "shell-mod-crm-tab is-active"
                : "shell-mod-crm-tab"
            }
            onClick={() => setCrmTab(id)}
          >
            {label}
            {id === "trash" && trash.length > 0 ? (
              <span className="shell-mod-crm-tab-count">{trash.length}</span>
            ) : null}
          </button>
        ))}
      </div>

      {crmTab === "contacts" ? (
        <>
          <div className="shell-mod-actions">
            <input
              id="crm-new-name"
              type="text"
              placeholder="Contact name"
              value={draftName}
              onChange={(e) => setDraftName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") onAdd();
              }}
            />
            <button
              type="button"
              id="btn-crm-add"
              className="cad-dialog-btn"
              onClick={onAdd}
            >
              Add contact
            </button>
          </div>

          <div className="shell-mod-crm-layout">
            <ul className="shell-mod-list" id="crm-contact-list">
              {contacts.length === 0 ? (
                <li className="cad-muted">No contacts yet.</li>
              ) : (
                contacts.map((c) => (
                  <li key={c.id}>
                    <button
                      type="button"
                      id={`crm-contact-${c.id}`}
                      className={
                        selectedId === c.id
                          ? "shell-mod-list-btn is-active"
                          : "shell-mod-list-btn"
                      }
                      onClick={() => setSelectedId(c.id)}
                    >
                      <strong>{c.name}</strong>
                      <span>{c.company || c.email || "—"}</span>
                    </button>
                  </li>
                ))
              )}
            </ul>

            <div className="shell-mod-crm-detail" id="crm-contact-detail">
              {!selected ? (
                <p className="cad-muted">Select a contact to edit.</p>
              ) : (
                <>
                  <label className="cad-field" htmlFor="crm-edit-name">
                    <span>Name</span>
                    <input
                      id="crm-edit-name"
                      type="text"
                      value={selected.name}
                      onChange={(e) =>
                        updateContact(selected.id, { name: e.target.value })
                      }
                    />
                  </label>
                  <label className="cad-field" htmlFor="crm-edit-company">
                    <span>Company</span>
                    <input
                      id="crm-edit-company"
                      type="text"
                      value={selected.company}
                      onChange={(e) =>
                        updateContact(selected.id, { company: e.target.value })
                      }
                    />
                  </label>
                  <label className="cad-field" htmlFor="crm-edit-email">
                    <span>Email</span>
                    <input
                      id="crm-edit-email"
                      type="email"
                      value={selected.email}
                      onChange={(e) =>
                        updateContact(selected.id, { email: e.target.value })
                      }
                    />
                  </label>
                  <label className="cad-field" htmlFor="crm-edit-phone">
                    <span>Phone</span>
                    <input
                      id="crm-edit-phone"
                      type="tel"
                      value={selected.phone}
                      onChange={(e) =>
                        updateContact(selected.id, { phone: e.target.value })
                      }
                    />
                  </label>
                  <label className="cad-field" htmlFor="crm-edit-notes">
                    <span>Notes</span>
                    <textarea
                      id="crm-edit-notes"
                      rows={3}
                      value={selected.notes}
                      onChange={(e) =>
                        updateContact(selected.id, { notes: e.target.value })
                      }
                    />
                  </label>
                  <div className="shell-mod-actions">
                    <button
                      type="button"
                      id="btn-crm-delete"
                      className="cad-dialog-btn ghost"
                      onClick={() => {
                        removeContact(selected.id);
                        setSelectedId(null);
                      }}
                    >
                      Delete
                    </button>
                  </div>
                  <p className="cad-dialog-note">
                    Updated {new Date(selected.updatedAt).toLocaleString()}
                  </p>
                </>
              )}
            </div>
          </div>

          <ProjectAttachmentsSection
            idPrefix="crm-project-att"
            heading="Project attachments"
            showEmailShare
            includeSurveyInShare
            defaultToEmail={selected?.email ?? ""}
          />
        </>
      ) : null}

      {crmTab === "notes" ? (
        <ProjectNotesPanel idPrefix="crm-project-notes" />
      ) : null}

      {crmTab === "board" ? (
        <KanbanBoardView
          cards={kanbanCards}
          contacts={contacts.map((c) => ({ id: c.id, name: c.name }))}
          salespeople={orgPrefs.salespeople}
          dragCardId={dragCardId}
          setDragCardId={setDragCardId}
          onStatus={setKanbanStatus}
          onUpdate={updateKanbanCard}
          onTrash={(card) => softDeleteLocalProject(card.projectId)}
          onEnsureCurrent={ensureCurrentOnBoard}
          onCopyProject={() => copyCurrentProjectDownload()}
        />
      ) : null}

      {crmTab === "shop" ? (
        <div className="shell-mod-crm-shop" id="crm-shop-panel">
          <p className="cad-dialog-note">{LOCAL_ORG_PREFS_HONESTY}</p>
          <dl className="shell-mod-totals" id="crm-shop-summary">
            <div>
              <dt>Organisation</dt>
              <dd>{orgPrefs.orgName.trim() || "—"}</dd>
            </div>
            <div>
              <dt>Shop code</dt>
              <dd>{orgPrefs.shopCode.trim() || "—"}</dd>
            </div>
            <div>
              <dt>Default tax / currency</dt>
              <dd>
                {orgPrefs.defaultTaxPct.toFixed(1)}% ·{" "}
                {orgPrefs.defaultCurrencyCode}
              </dd>
            </div>
            <div>
              <dt>Default salesperson</dt>
              <dd>
                {resolveSalespersonName(
                  orgPrefs,
                  orgPrefs.defaultSalespersonId,
                ) || "—"}
              </dd>
            </div>
            <div>
              <dt>Salespeople</dt>
              <dd>
                {orgPrefs.salespeople.length === 0
                  ? "None yet"
                  : orgPrefs.salespeople
                      .map((sp) => `${sp.name} (${sp.id})`)
                      .join(", ")}
              </dd>
            </div>
          </dl>
          <div className="shell-mod-actions">
            <button
              type="button"
              id="btn-crm-open-org-prefs"
              className="cad-dialog-btn"
              onClick={() => openOrgPrefs()}
            >
              Edit shop / org prefs…
            </button>
          </div>
        </div>
      ) : null}

      {crmTab === "trash" ? (
        <div className="shell-mod-trash" id="crm-trash-panel">
          <p className="cad-dialog-note">{LOCAL_HONESTY}</p>
          <div className="shell-mod-actions">
            <button
              type="button"
              id="btn-crm-empty-trash"
              className="cad-dialog-btn ghost"
              disabled={trash.length === 0}
              onClick={() => {
                if (
                  window.confirm(
                    "Permanently empty local trash? This cannot be undone.",
                  )
                ) {
                  emptyTrash();
                }
              }}
            >
              Empty trash
            </button>
          </div>
          {trash.length === 0 ? (
            <p className="cad-muted">Trash is empty.</p>
          ) : (
            <ul className="shell-mod-list shell-mod-trash-list" id="crm-trash-list">
              {trash.map((t) => (
                <li key={t.id}>
                  <div className="shell-mod-trash-row">
                    <div>
                      <strong>{t.name}</strong>
                      <span>
                        {t.kind === "alternative" ? "Design" : "Project"} ·{" "}
                        {new Date(t.deletedAt).toLocaleString()}
                        {t.sourceProjectName
                          ? ` · from ${t.sourceProjectName}`
                          : ""}
                      </span>
                    </div>
                    <div className="shell-mod-actions">
                      <button
                        type="button"
                        id={`btn-crm-restore-${t.id}`}
                        className="cad-dialog-btn"
                        onClick={() => restoreFromLocalTrash(t.id)}
                      >
                        Restore
                      </button>
                      <button
                        type="button"
                        id={`btn-crm-purge-${t.id}`}
                        className="cad-dialog-btn ghost"
                        onClick={() => purgeTrashEntry(t.id)}
                      >
                        Delete forever
                      </button>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : null}
    </div>
  );
}

function KanbanBoardView({
  cards,
  contacts,
  salespeople,
  dragCardId,
  setDragCardId,
  onStatus,
  onUpdate,
  onTrash,
  onEnsureCurrent,
  onCopyProject,
}: {
  cards: KanbanCard[];
  contacts: Array<{ id: string; name: string }>;
  salespeople: readonly OrgSalesperson[];
  dragCardId: string | null;
  setDragCardId: (id: string | null) => void;
  onStatus: (cardId: string, status: KanbanStatus) => void;
  onUpdate: (
    cardId: string,
    patch: Partial<Omit<KanbanCard, "id" | "createdAt">>,
  ) => void;
  onTrash: (card: KanbanCard) => void;
  onEnsureCurrent: () => void;
  onCopyProject: () => void;
}) {
  const byStatus = useMemo(() => {
    const map: Record<KanbanStatus, KanbanCard[]> = {
      lead: [],
      design: [],
      quote: [],
      ordered: [],
      done: [],
    };
    for (const c of cards) {
      map[c.status]?.push(c);
    }
    return map;
  }, [cards]);

  return (
    <div className="shell-mod-kanban" id="crm-kanban-board">
      <p className="cad-dialog-note">{LOCAL_HONESTY}</p>
      <div className="shell-mod-actions">
        <button
          type="button"
          id="btn-crm-kanban-add-current"
          className="cad-dialog-btn"
          onClick={onEnsureCurrent}
        >
          Add open project
        </button>
        <button
          type="button"
          id="btn-crm-kanban-copy-project"
          className="cad-dialog-btn"
          onClick={onCopyProject}
        >
          Copy project…
        </button>
      </div>
      <div className="shell-mod-kanban-cols" id="crm-kanban-columns">
        {KANBAN_COLUMNS.map((col) => (
          <div
            key={col.id}
            className="shell-mod-kanban-col"
            id={`crm-kanban-col-${col.id}`}
            data-status={col.id}
            onDragOver={(e) => {
              e.preventDefault();
              e.dataTransfer.dropEffect = "move";
            }}
            onDrop={(e) => {
              e.preventDefault();
              const id =
                e.dataTransfer.getData("text/kanban-card") || dragCardId;
              if (id) onStatus(id, col.id);
              setDragCardId(null);
            }}
          >
            <header className="shell-mod-kanban-col-head">
              <strong>{col.label}</strong>
              <span>{byStatus[col.id].length}</span>
            </header>
            <ul className="shell-mod-kanban-cards">
              {byStatus[col.id].map((card) => (
                <li key={card.id}>
                  <article
                    className={
                      dragCardId === card.id
                        ? "shell-mod-kanban-card is-dragging"
                        : "shell-mod-kanban-card"
                    }
                    id={`crm-kanban-card-${card.id}`}
                    draggable
                    onDragStart={(e) => {
                      setDragCardId(card.id);
                      e.dataTransfer.setData("text/kanban-card", card.id);
                      e.dataTransfer.effectAllowed = "move";
                    }}
                    onDragEnd={() => setDragCardId(null)}
                  >
                    <strong>{card.name}</strong>
                    <span className="shell-mod-kanban-meta">
                      {card.fileName || card.projectId.slice(0, 8)}
                    </span>
                    <label className="shell-mod-kanban-contact">
                      <span>Contact</span>
                      <select
                        id={`crm-kanban-contact-${card.id}`}
                        value={card.contactId ?? ""}
                        onChange={(e) =>
                          onUpdate(card.id, {
                            contactId: e.target.value || null,
                          })
                        }
                      >
                        <option value="">—</option>
                        {contacts.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="shell-mod-kanban-contact">
                      <span>Salesperson</span>
                      <select
                        id={`crm-kanban-sales-${card.id}`}
                        value={card.salespersonId ?? ""}
                        onChange={(e) =>
                          onUpdate(card.id, {
                            salespersonId: e.target.value || null,
                          })
                        }
                      >
                        <option value="">—</option>
                        {salespeople.map((sp) => (
                          <option key={sp.id} value={sp.id}>
                            {sp.name}
                          </option>
                        ))}
                      </select>
                    </label>
                    <div className="shell-mod-actions">
                      <button
                        type="button"
                        id={`btn-crm-kanban-trash-${card.id}`}
                        className="cad-dialog-btn ghost"
                        onClick={() => {
                          if (
                            window.confirm(
                              `Move "${card.name}" to local trash?`,
                            )
                          ) {
                            onTrash(card);
                          }
                        }}
                      >
                        Trash
                      </button>
                    </div>
                  </article>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </div>
  );
}
