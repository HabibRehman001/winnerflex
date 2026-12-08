import { useMemo, useState } from "react";
import { useProjectStatus } from "./projectStore.js";
import {
  resolveSalespersonName,
  useShellModulesStore,
  type ProjectNote,
  type ProjectNoteSource,
} from "./shellModulesStore.js";

const LOCAL_HONESTY =
  "Local project notes / design changelog — persisted in .scproj; not Flex Cloud audit.";

const SOURCE_LABEL: Record<ProjectNoteSource, string> = {
  manual: "Note",
  save: "Save",
  accept_order: "Order",
};

function formatNoteTime(iso: string): string {
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return iso;
  try {
    return new Date(t).toLocaleString();
  } catch {
    return iso;
  }
}

function noteAuthorLabel(note: ProjectNote): string {
  const name = note.authorName?.trim();
  if (name) return name;
  if (note.authorId) return note.authorId;
  return "";
}

/**
 * Timestamped project notes / design changelog.
 * Mounted under CRM → Notes; also opened from Design menu.
 */
export function ProjectNotesPanel({
  idPrefix = "crm-project-notes",
}: {
  idPrefix?: string;
}) {
  const project = useProjectStatus();
  const projectNotes = useShellModulesStore((s) => s.projectNotes);
  const orgPrefs = useShellModulesStore((s) => s.orgPrefs);
  const offerSalespersonId = useShellModulesStore(
    (s) => s.offer.salespersonId,
  );
  const addProjectNote = useShellModulesStore((s) => s.addProjectNote);
  const updateProjectNote = useShellModulesStore((s) => s.updateProjectNote);
  const removeProjectNote = useShellModulesStore((s) => s.removeProjectNote);

  const [draft, setDraft] = useState("");
  /** null = use offer / org default; "" = explicitly none. */
  const [authorOverride, setAuthorOverride] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editText, setEditText] = useState("");

  const projectId = project.projectId ?? "local-unsaved";

  const notes = useMemo(
    () =>
      projectNotes.filter(
        (n) =>
          n.projectId === projectId ||
          (!project.projectId && n.projectId === "local-unsaved"),
      ),
    [projectNotes, projectId, project.projectId],
  );

  const selectedAuthor =
    authorOverride !== null
      ? authorOverride
      : (offerSalespersonId || orgPrefs.defaultSalespersonId || "");

  const onAdd = () => {
    const id = addProjectNote({
      text: draft,
      projectId,
      authorId: selectedAuthor || null,
      source: "manual",
    });
    if (id) setDraft("");
  };

  const beginEdit = (note: ProjectNote) => {
    setEditingId(note.id);
    setEditText(note.text);
  };

  const commitEdit = () => {
    if (!editingId) return;
    updateProjectNote(editingId, editText);
    setEditingId(null);
    setEditText("");
  };

  return (
    <div
      className="shell-mod-project-notes"
      id={idPrefix}
      aria-label="Project notes"
    >
      <header className="shell-mod-head">
        <h4>Project notes</h4>
        <p>{LOCAL_HONESTY}</p>
      </header>

      <div className="shell-mod-notes-compose" id={`${idPrefix}-compose`}>
        <label className="cad-field" htmlFor={`${idPrefix}-author`}>
          <span>Author (salesperson)</span>
          <select
            id={`${idPrefix}-author`}
            value={selectedAuthor}
            onChange={(e) => setAuthorOverride(e.target.value)}
          >
            <option value="">— none —</option>
            {orgPrefs.salespeople.map((sp) => (
              <option key={sp.id} value={sp.id}>
                {sp.name || sp.id}
              </option>
            ))}
          </select>
        </label>
        <label className="cad-field" htmlFor={`${idPrefix}-draft`}>
          <span>New note</span>
          <textarea
            id={`${idPrefix}-draft`}
            rows={3}
            value={draft}
            placeholder="Design change, customer request, site remark…"
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) onAdd();
            }}
          />
        </label>
        <div className="shell-mod-actions">
          <button
            type="button"
            id={`${idPrefix}-add`}
            className="cad-dialog-btn"
            disabled={!draft.trim()}
            onClick={onAdd}
          >
            Add note
          </button>
          {selectedAuthor ? (
            <span className="cad-muted" id={`${idPrefix}-author-hint`}>
              Signing as{" "}
              {resolveSalespersonName(orgPrefs, selectedAuthor) ||
                selectedAuthor}
            </span>
          ) : null}
        </div>
      </div>

      <ul className="shell-mod-notes-list" id={`${idPrefix}-list`}>
        {notes.length === 0 ? (
          <li className="cad-muted" id={`${idPrefix}-empty`}>
            No notes yet for this project.
          </li>
        ) : (
          notes.map((note) => {
            const author = noteAuthorLabel(note);
            const isEditing = editingId === note.id;
            return (
              <li
                key={note.id}
                className="shell-mod-notes-item"
                id={`${idPrefix}-item-${note.id}`}
              >
                <div className="shell-mod-notes-meta">
                  <time dateTime={note.createdAt}>
                    {formatNoteTime(note.createdAt)}
                  </time>
                  <span
                    className="shell-mod-notes-source"
                    data-source={note.source}
                  >
                    {SOURCE_LABEL[note.source]}
                  </span>
                  {author ? (
                    <span className="shell-mod-notes-author">{author}</span>
                  ) : null}
                </div>
                {isEditing ? (
                  <>
                    <textarea
                      id={`${idPrefix}-edit-${note.id}`}
                      rows={3}
                      value={editText}
                      onChange={(e) => setEditText(e.target.value)}
                    />
                    <div className="shell-mod-actions">
                      <button
                        type="button"
                        id={`${idPrefix}-save-${note.id}`}
                        className="cad-dialog-btn"
                        onClick={commitEdit}
                      >
                        Save
                      </button>
                      <button
                        type="button"
                        id={`${idPrefix}-cancel-${note.id}`}
                        className="cad-dialog-btn ghost"
                        onClick={() => {
                          setEditingId(null);
                          setEditText("");
                        }}
                      >
                        Cancel
                      </button>
                    </div>
                  </>
                ) : (
                  <>
                    <p className="shell-mod-notes-text">{note.text}</p>
                    <div className="shell-mod-actions">
                      {note.source === "manual" ? (
                        <button
                          type="button"
                          id={`${idPrefix}-edit-btn-${note.id}`}
                          className="cad-dialog-btn ghost"
                          onClick={() => beginEdit(note)}
                        >
                          Edit
                        </button>
                      ) : null}
                      <button
                        type="button"
                        id={`${idPrefix}-delete-${note.id}`}
                        className="cad-dialog-btn ghost"
                        onClick={() => removeProjectNote(note.id)}
                      >
                        Delete
                      </button>
                    </div>
                  </>
                )}
              </li>
            );
          })
        )}
      </ul>
    </div>
  );
}
