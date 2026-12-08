/**
 * Wave 12 · Lane 15 — History list panel (Cursor / Edit).
 * Lists undo stack labels; click jumps via multi undo/redo.
 * Session-only — not persisted in .scproj.
 */

import {
  HISTORY_SESSION_HONESTY,
  jumpHistoryFuture,
  jumpHistoryPast,
  useHistoryList,
  type HistoryListEntry,
} from "./sceneStore.js";

function HistoryRow({
  entry,
  onJump,
}: {
  entry: HistoryListEntry;
  onJump: (entry: HistoryListEntry) => void;
}) {
  const kindLabel = entry.kind === "past" ? "Undo" : "Redo";
  return (
    <li
      className={`cad-history-item cad-history-item-${entry.kind}`}
      id={`cad-history-row-${entry.id}`}
      data-testid={`cad-history-row-${entry.id}`}
      data-history-kind={entry.kind}
      data-history-index={entry.index}
    >
      <button
        type="button"
        className="cad-history-jump"
        id={`btn-history-jump-${entry.id}`}
        data-testid={`btn-history-jump-${entry.id}`}
        title={`${kindLabel} ${entry.steps}× · ${entry.label}`}
        onClick={() => onJump(entry)}
      >
        <span className="cad-history-kind" aria-hidden="true">
          {entry.kind === "past" ? "↶" : "↷"}
        </span>
        <span className="cad-history-label">{entry.label}</span>
        {entry.steps > 1 ? (
          <span className="cad-muted cad-history-steps">{entry.steps}×</span>
        ) : null}
      </button>
    </li>
  );
}

/**
 * Cursor-tab History list: past (oldest→newest), Current, then future.
 */
export function HistoryListPanel() {
  const { past, future, pastCount, futureCount } = useHistoryList();
  const empty = pastCount === 0 && futureCount === 0;

  const onJump = (entry: HistoryListEntry) => {
    if (entry.kind === "past") jumpHistoryPast(entry.index);
    else jumpHistoryFuture(entry.index);
  };

  return (
    <section
      className="cad-panel cad-history-list-panel"
      id="history-list-panel"
      data-testid="history-list-panel"
      aria-label="History"
    >
      <h3>
        History{" "}
        <span className="cad-muted" id="history-list-counts">
          {empty
            ? "(empty)"
            : `(${pastCount} undo${futureCount ? ` · ${futureCount} redo` : ""})`}
        </span>
      </h3>
      <p className="cad-muted" id="history-list-honesty">
        {HISTORY_SESSION_HONESTY}
      </p>

      {empty ? (
        <p className="cad-muted" id="history-list-empty">
          No edits yet — undo stack fills as you change the drawing.
        </p>
      ) : (
        <ul className="cad-history-list" id="history-list" data-testid="history-list">
          {past.map((entry) => (
            <HistoryRow key={entry.id} entry={entry} onJump={onJump} />
          ))}
          <li
            className="cad-history-item cad-history-item-current"
            id="cad-history-row-current"
            data-testid="cad-history-row-current"
            aria-current="step"
          >
            <span className="cad-history-current-label">Current</span>
          </li>
          {future.map((entry) => (
            <HistoryRow key={entry.id} entry={entry} onJump={onJump} />
          ))}
        </ul>
      )}
    </section>
  );
}

export default HistoryListPanel;
