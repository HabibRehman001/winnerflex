import { useEffect, useRef, useState } from "react";
import { parseCalculatorExpression } from "@studiocad/pricing";
import {
  attachmentStorageHonestyNote,
  createAttachmentObjectUrl,
  probeAttachmentStorage,
  revokeAttachmentObjectUrl,
  type AttachmentStorageMode,
} from "./attachmentIdb.js";
import { ProjectAttachmentsSection } from "./ProjectAttachments.js";
import { isOpeningKind } from "./openings.js";
import { useProjectStatus } from "./projectStore.js";
import {
  applyLaserLengthToSelectedWall,
  applySurveyOpeningDims,
  rebuildRoomFromSurveyLegs,
  resolveSurveyTargetWall,
  sceneWallsToSurveyLegs,
  setRoomHeightMm,
  setRoomName,
  useCadScene,
} from "./sceneStore.js";
import { useShellModulesStore } from "./shellModulesStore.js";
import type { SurveyOpeningKind } from "./shellModulesStore.js";
import { DEMO_KITCHEN_SURVEY_WALL_LEGS } from "./demoKitchen.js";
import { usePerspectiveStore } from "./perspectiveStore.js";

function formatBytes(n: number): string {
  if (!Number.isFinite(n) || n < 0) return "—";
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

function parseMm(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const fromCalc = parseCalculatorExpression(trimmed);
  const n = fromCalc ?? Number.parseFloat(trimmed.replace(/,/g, ""));
  if (!Number.isFinite(n)) return null;
  return n;
}

function SurveyPhotoThumb({
  id,
  fileName,
  blobStored,
  mimeType,
}: {
  id: string;
  fileName: string;
  blobStored: boolean;
  mimeType: string;
}) {
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    let objectUrl: string | null = null;
    if (!blobStored || !mimeType.startsWith("image/")) {
      setUrl(null);
      return () => undefined;
    }
    void createAttachmentObjectUrl(id).then((u) => {
      if (!alive) {
        revokeAttachmentObjectUrl(u);
        return;
      }
      objectUrl = u;
      setUrl(u);
    });
    return () => {
      alive = false;
      revokeAttachmentObjectUrl(objectUrl);
    };
  }, [id, blobStored, mimeType]);

  if (!url) {
    return (
      <span className="shell-mod-att-badge" title={fileName}>
        IMG
      </span>
    );
  }

  return (
    <button
      type="button"
      className="shell-mod-att-thumb"
      id={`survey-photo-thumb-${id}`}
      title="View photo"
      onClick={() => window.open(url, "_blank", "noopener,noreferrer")}
    >
      <img src={url} alt={fileName} />
    </button>
  );
}

/**
 * Room Survey module — laser-style numeric measure entry → CadScene walls /
 * openings, checklist, and local photo vault. No Bluetooth laser hardware.
 */
export function SurveyPanel() {
  const survey = useShellModulesStore((s) => s.survey);
  const setSurveyRoomName = useShellModulesStore((s) => s.setSurveyRoomName);
  const setSurveyNotes = useShellModulesStore((s) => s.setSurveyNotes);
  const toggleSurveyCheck = useShellModulesStore((s) => s.toggleSurveyCheck);
  const setSurveyMeasure = useShellModulesStore((s) => s.setSurveyMeasure);
  const setSurveyLaserEntryMm = useShellModulesStore(
    (s) => s.setSurveyLaserEntryMm,
  );
  const setSurveyCeilingHeightMm = useShellModulesStore(
    (s) => s.setSurveyCeilingHeightMm,
  );
  const addSurveyWallLeg = useShellModulesStore((s) => s.addSurveyWallLeg);
  const updateSurveyWallLeg = useShellModulesStore((s) => s.updateSurveyWallLeg);
  const removeSurveyWallLeg = useShellModulesStore((s) => s.removeSurveyWallLeg);
  const setSurveyWallLegs = useShellModulesStore((s) => s.setSurveyWallLegs);
  const moveSurveyWallLeg = useShellModulesStore((s) => s.moveSurveyWallLeg);
  const addSurveyOpeningMeasure = useShellModulesStore(
    (s) => s.addSurveyOpeningMeasure,
  );
  const updateSurveyOpeningMeasure = useShellModulesStore(
    (s) => s.updateSurveyOpeningMeasure,
  );
  const removeSurveyOpeningMeasure = useShellModulesStore(
    (s) => s.removeSurveyOpeningMeasure,
  );
  const addSurveyPhotoFiles = useShellModulesStore(
    (s) => s.addSurveyPhotoFiles,
  );
  const removeSurveyPhoto = useShellModulesStore((s) => s.removeSurveyPhoto);
  const projectStatus = useProjectStatus();
  const scene = useCadScene();
  const showToast = usePerspectiveStore((s) => s.showToast);
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [photoMsg, setPhotoMsg] = useState<string | null>(null);
  const [measureMsg, setMeasureMsg] = useState<string | null>(null);
  const [storageMode, setStorageMode] =
    useState<AttachmentStorageMode>("indexeddb");

  const projectId =
    projectStatus.projectId ?? projectStatus.header?.id ?? "local-unsaved";
  const doneCount = survey.checklist.filter((c) => c.done).length;
  const wallLegs = survey.wallLegs ?? [];
  const openingMeasures = survey.openingMeasures ?? [];
  const targetWall = resolveSurveyTargetWall();
  const targetLen = targetWall
    ? Math.round(
        Math.hypot(
          targetWall.end.x - targetWall.start.x,
          targetWall.end.y - targetWall.start.y,
        ),
      )
    : null;
  const sceneOpenings = scene.objects.filter(
    (o) => isOpeningKind(o.kind) && o.wallId,
  );

  useEffect(() => {
    void probeAttachmentStorage().then((p) => setStorageMode(p.mode));
  }, []);

  const onAttach = async (files: FileList | null) => {
    if (!files?.length) return;
    setBusy(true);
    setPhotoMsg(null);
    try {
      const result = await addSurveyPhotoFiles(projectId, Array.from(files));
      if (!result.ok) {
        setPhotoMsg(result.error ?? "Attach failed");
      } else if (result.added.length === 0) {
        setPhotoMsg(result.error ?? "No photos attached.");
      } else {
        setPhotoMsg(
          `Stored ${result.added.length} photo${result.added.length === 1 ? "" : "s"} locally`,
        );
      }
    } finally {
      setBusy(false);
    }
  };

  const onView = async (id: string, blobStored: boolean) => {
    if (!blobStored) {
      setPhotoMsg("Photo blob not available in this session.");
      return;
    }
    const url = await createAttachmentObjectUrl(id);
    if (!url) {
      setPhotoMsg("Could not open photo blob.");
      return;
    }
    window.open(url, "_blank", "noopener,noreferrer");
    window.setTimeout(() => revokeAttachmentObjectUrl(url), 60_000);
  };

  const applyLaser = () => {
    const mm = parseMm(survey.laserEntryMm);
    if (mm == null || mm < 50) {
      setMeasureMsg("Enter a wall length ≥ 50 mm (typed entry only).");
      return;
    }
    const ok = applyLaserLengthToSelectedWall(mm);
    if (!ok) {
      setMeasureMsg("No wall selected — click a wall in plan first.");
      return;
    }
    setMeasureMsg(
      `Applied ${Math.round(mm)} mm to ${targetWall?.name ?? "wall"} (manual laser entry).`,
    );
    showToast(`Laser entry → ${Math.round(mm)} mm`);
  };

  const applyCeiling = () => {
    const mm = parseMm(survey.ceilingHeightMm);
    if (mm == null || mm < 1800) {
      setMeasureMsg("Ceiling height must be ≥ 1800 mm.");
      return;
    }
    setRoomHeightMm(mm);
    const heightCheck = survey.checklist.find((c) => c.id === "chk-height");
    if (heightCheck) setSurveyMeasure("chk-height", String(Math.round(mm)));
    setMeasureMsg(`Room height set to ${Math.round(mm)} mm.`);
    showToast(`Room height ${Math.round(mm)} mm`);
  };

  const applyWallSequence = () => {
    const legs = wallLegs
      .map((leg) => {
        const lengthMm = parseMm(leg.lengthMm);
        const turn = parseMm(leg.turnDeg);
        if (lengthMm == null) return null;
        return {
          lengthMm,
          turnDeg: turn ?? 90,
          label: leg.label,
        };
      })
      .filter((l): l is { lengthMm: number; turnDeg: number; label: string } =>
        Boolean(l),
      );
    const result = rebuildRoomFromSurveyLegs(legs);
    if (!result.ok) {
      setMeasureMsg(result.error);
      return;
    }
    if (survey.roomName.trim()) setRoomName(survey.roomName.trim());
    const ceiling = parseMm(survey.ceilingHeightMm);
    if (ceiling != null && ceiling >= 1800) setRoomHeightMm(ceiling);
    // Sync width/depth checklist from first two legs when present.
    if (legs[0]) setSurveyMeasure("chk-width", String(Math.round(legs[0].lengthMm)));
    if (legs[1]) setSurveyMeasure("chk-depth", String(Math.round(legs[1].lengthMm)));
    setMeasureMsg(
      `Rebuilt room: ${result.walls} walls${result.closed ? " (closed)" : ""}.`,
    );
    showToast(`Survey → ${result.walls} walls`);
  };

  const pullFromScene = () => {
    const legs = sceneWallsToSurveyLegs();
    if (legs.length === 0) {
      setMeasureMsg("Scene has no walls to pull.");
      return;
    }
    setSurveyWallLegs(
      legs.map((leg, i) => ({
        id: `leg-scene-${i + 1}`,
        lengthMm: String(leg.lengthMm),
        turnDeg: String(leg.turnDeg ?? 90),
        label: leg.label ?? `Wall ${i + 1}`,
      })),
    );
    setSurveyCeilingHeightMm(String(scene.roomHeightMm));
    setSurveyRoomName(scene.roomName);
    // Seed opening measures from scene openings (merge by id).
    const existing = new Set(
      openingMeasures.map((o) => o.openingId).filter(Boolean),
    );
    for (const o of sceneOpenings) {
      if (existing.has(o.id)) continue;
      addSurveyOpeningMeasure({
        openingId: o.id,
        kind: o.kind as SurveyOpeningKind,
        label: o.name,
        widthMm: String(Math.round(o.width)),
        heightMm: String(Math.round(o.height)),
        sillMm: String(Math.round(o.z)),
      });
    }
    setMeasureMsg(`Pulled ${legs.length} wall legs from CadScene.`);
  };

  const loadDemoLegs = () => {
    setSurveyWallLegs(
      DEMO_KITCHEN_SURVEY_WALL_LEGS.map((l) => ({
        id: l.id,
        lengthMm: String(l.lengthMm),
        turnDeg: String(l.turnDeg),
        label: l.label,
      })),
    );
    setSurveyCeilingHeightMm("2500");
    setMeasureMsg("Loaded demo kitchen wall sequence (4200×3600).");
  };

  const applyOpeningRow = (id: string) => {
    const row = openingMeasures.find((o) => o.id === id);
    if (!row) return;
    if (!row.openingId) {
      setMeasureMsg("Link this row to a scene opening first.");
      return;
    }
    const widthMm = parseMm(row.widthMm) ?? undefined;
    const heightMm = parseMm(row.heightMm) ?? undefined;
    const sillMm = parseMm(row.sillMm) ?? undefined;
    const ok = applySurveyOpeningDims(row.openingId, {
      widthMm,
      heightMm,
      sillMm,
    });
    if (!ok) {
      setMeasureMsg("Could not apply — opening missing from scene.");
      return;
    }
    setMeasureMsg(`Applied opening dims to ${row.label}.`);
    showToast(`Opening → ${row.label}`);
  };

  return (
    <div
      className="shell-mod-panel shell-mod-survey"
      id="shell-module-survey"
      aria-label="Room Survey module"
    >
      <header className="shell-mod-head">
        <h3>Room Survey</h3>
        <p>Laser-style mm entry → walls · local photo vault</p>
      </header>

      <p className="cad-dialog-note shell-mod-survey-honesty" id="survey-laser-honesty">
        Honesty: typed millimetre entry only — no Bluetooth HID laser, LiDAR, or
        Cyncly Scan hardware. Measures persist with the project checklist and
        .scproj room walls when you Save.
      </p>

      <label className="cad-field" htmlFor="survey-room-name">
        <span>Room</span>
        <input
          id="survey-room-name"
          type="text"
          value={survey.roomName}
          onChange={(e) => setSurveyRoomName(e.target.value)}
        />
      </label>

      <section
        className="shell-mod-survey-laser"
        id="survey-laser-section"
        aria-label="Manual laser entry"
      >
        <header className="shell-mod-att-head">
          <h4>Laser entry (selected wall)</h4>
          <p id="survey-laser-target">
            {targetWall
              ? `${targetWall.name} · ${targetLen ?? "—"} mm`
              : "No wall — select one in plan"}
          </p>
        </header>
        <div className="shell-mod-survey-laser-row">
          <label className="cad-field" htmlFor="survey-laser-mm">
            <span>Length mm</span>
            <input
              id="survey-laser-mm"
              type="text"
              inputMode="decimal"
              placeholder="e.g. 3200 or =3000+200"
              value={survey.laserEntryMm}
              onChange={(e) => setSurveyLaserEntryMm(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  applyLaser();
                }
              }}
            />
          </label>
          <button
            type="button"
            id="btn-survey-apply-laser"
            className="cad-dialog-btn"
            onClick={applyLaser}
          >
            Apply to wall
          </button>
        </div>
        <div className="shell-mod-survey-laser-row">
          <label className="cad-field" htmlFor="survey-ceiling-mm">
            <span>Ceiling height mm</span>
            <input
              id="survey-ceiling-mm"
              type="text"
              inputMode="decimal"
              placeholder="2500"
              value={survey.ceilingHeightMm}
              onChange={(e) => setSurveyCeilingHeightMm(e.target.value)}
            />
          </label>
          <button
            type="button"
            id="btn-survey-apply-ceiling"
            className="cad-dialog-btn"
            onClick={applyCeiling}
          >
            Apply height
          </button>
        </div>
      </section>

      <section
        className="shell-mod-survey-legs"
        id="survey-wall-legs-section"
        aria-label="Sequential wall lengths"
      >
        <header className="shell-mod-att-head">
          <h4>Wall sequence</h4>
          <p>Lengths + exterior turn (° CCW) rebuild the room polygon</p>
        </header>
        <div className="shell-mod-actions shell-mod-survey-leg-actions">
          <button
            type="button"
            id="btn-survey-add-leg"
            className="cad-dialog-btn"
            onClick={() =>
              addSurveyWallLeg({
                lengthMm: "",
                turnDeg: "90",
                label: `Wall ${wallLegs.length + 1}`,
              })
            }
          >
            Add leg
          </button>
          <button
            type="button"
            id="btn-survey-pull-walls"
            className="cad-dialog-btn"
            onClick={pullFromScene}
          >
            Pull from scene
          </button>
          <button
            type="button"
            id="btn-survey-demo-legs"
            className="cad-dialog-btn"
            onClick={loadDemoLegs}
          >
            Demo 4200×3600
          </button>
          <button
            type="button"
            id="btn-survey-apply-legs"
            className="cad-dialog-btn cad-dialog-btn-primary"
            onClick={applyWallSequence}
          >
            Apply → walls
          </button>
        </div>
        <ul className="shell-mod-survey-leg-list" id="survey-wall-leg-list">
          {wallLegs.length === 0 ? (
            <li className="cad-muted">No wall legs — add lengths or pull from scene.</li>
          ) : (
            wallLegs.map((leg, idx) => (
              <li key={leg.id} id={`survey-leg-${leg.id}`}>
                <span className="shell-mod-survey-leg-idx">{idx + 1}</span>
                <input
                  type="text"
                  id={`survey-leg-label-${leg.id}`}
                  aria-label={`Wall ${idx + 1} label`}
                  value={leg.label}
                  onChange={(e) =>
                    updateSurveyWallLeg(leg.id, { label: e.target.value })
                  }
                />
                <input
                  type="text"
                  inputMode="decimal"
                  id={`survey-leg-len-${leg.id}`}
                  aria-label={`${leg.label} length mm`}
                  placeholder="mm"
                  value={leg.lengthMm}
                  onChange={(e) =>
                    updateSurveyWallLeg(leg.id, { lengthMm: e.target.value })
                  }
                />
                <input
                  type="text"
                  inputMode="decimal"
                  id={`survey-leg-turn-${leg.id}`}
                  aria-label={`${leg.label} turn degrees`}
                  placeholder="°"
                  title="Exterior turn after this leg (CCW °)"
                  value={leg.turnDeg}
                  onChange={(e) =>
                    updateSurveyWallLeg(leg.id, { turnDeg: e.target.value })
                  }
                />
                <div className="shell-mod-survey-leg-move">
                  <button
                    type="button"
                    id={`btn-survey-leg-up-${leg.id}`}
                    className="shell-mod-link-btn"
                    disabled={idx === 0}
                    onClick={() => moveSurveyWallLeg(leg.id, -1)}
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    id={`btn-survey-leg-down-${leg.id}`}
                    className="shell-mod-link-btn"
                    disabled={idx === wallLegs.length - 1}
                    onClick={() => moveSurveyWallLeg(leg.id, 1)}
                  >
                    ↓
                  </button>
                  <button
                    type="button"
                    id={`btn-survey-leg-del-${leg.id}`}
                    className="shell-mod-link-btn"
                    onClick={() => removeSurveyWallLeg(leg.id)}
                  >
                    ✕
                  </button>
                </div>
              </li>
            ))
          )}
        </ul>
      </section>

      <section
        className="shell-mod-survey-openings"
        id="survey-openings-section"
        aria-label="Opening dimensions"
      >
        <header className="shell-mod-att-head">
          <h4>Opening dims</h4>
          <p>Door / window / niche width × height × sill (mm)</p>
        </header>
        <div className="shell-mod-actions">
          <button
            type="button"
            id="btn-survey-add-opening"
            className="cad-dialog-btn"
            onClick={() =>
              addSurveyOpeningMeasure({
                kind: "door",
                label: "Door",
                widthMm: "900",
                heightMm: "2100",
                sillMm: "0",
              })
            }
          >
            Add opening row
          </button>
        </div>
        <ul className="shell-mod-survey-opening-list" id="survey-opening-list">
          {openingMeasures.length === 0 ? (
            <li className="cad-muted">
              No opening measures — add a row or Pull from scene.
            </li>
          ) : (
            openingMeasures.map((row) => (
              <li key={row.id} id={`survey-opening-${row.id}`}>
                <select
                  id={`survey-opening-kind-${row.id}`}
                  aria-label={`${row.label} kind`}
                  value={row.kind}
                  onChange={(e) =>
                    updateSurveyOpeningMeasure(row.id, {
                      kind: e.target.value as SurveyOpeningKind,
                    })
                  }
                >
                  <option value="door">Door</option>
                  <option value="window">Window</option>
                  <option value="niche">Niche</option>
                  <option value="other">Other</option>
                </select>
                <input
                  type="text"
                  id={`survey-opening-label-${row.id}`}
                  aria-label="Opening label"
                  value={row.label}
                  onChange={(e) =>
                    updateSurveyOpeningMeasure(row.id, {
                      label: e.target.value,
                    })
                  }
                />
                <select
                  id={`survey-opening-link-${row.id}`}
                  aria-label="Link to scene opening"
                  value={row.openingId ?? ""}
                  onChange={(e) =>
                    updateSurveyOpeningMeasure(row.id, {
                      openingId: e.target.value || null,
                    })
                  }
                >
                  <option value="">— not linked —</option>
                  {sceneOpenings.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.name} ({o.kind})
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  inputMode="decimal"
                  id={`survey-opening-w-${row.id}`}
                  aria-label="Width mm"
                  placeholder="W"
                  value={row.widthMm}
                  onChange={(e) =>
                    updateSurveyOpeningMeasure(row.id, {
                      widthMm: e.target.value,
                    })
                  }
                />
                <input
                  type="text"
                  inputMode="decimal"
                  id={`survey-opening-h-${row.id}`}
                  aria-label="Height mm"
                  placeholder="H"
                  value={row.heightMm}
                  onChange={(e) =>
                    updateSurveyOpeningMeasure(row.id, {
                      heightMm: e.target.value,
                    })
                  }
                />
                <input
                  type="text"
                  inputMode="decimal"
                  id={`survey-opening-sill-${row.id}`}
                  aria-label="Sill mm"
                  placeholder="Sill"
                  value={row.sillMm}
                  onChange={(e) =>
                    updateSurveyOpeningMeasure(row.id, {
                      sillMm: e.target.value,
                    })
                  }
                />
                <button
                  type="button"
                  id={`btn-survey-opening-apply-${row.id}`}
                  className="shell-mod-link-btn"
                  onClick={() => applyOpeningRow(row.id)}
                >
                  Apply
                </button>
                <button
                  type="button"
                  id={`btn-survey-opening-del-${row.id}`}
                  className="shell-mod-link-btn"
                  onClick={() => removeSurveyOpeningMeasure(row.id)}
                >
                  ✕
                </button>
              </li>
            ))
          )}
        </ul>
      </section>

      {measureMsg ? (
        <p className="cad-dialog-note" id="survey-measure-msg">
          {measureMsg}
        </p>
      ) : null}

      <p className="cad-dialog-note" id="survey-progress">
        Checklist {doneCount}/{survey.checklist.length} complete
      </p>

      <ul className="shell-mod-check-list" id="survey-checklist">
        {survey.checklist.map((item) => (
          <li key={item.id} id={`survey-check-${item.id}`}>
            <label className="shell-mod-check">
              <input
                type="checkbox"
                checked={item.done}
                onChange={() => toggleSurveyCheck(item.id)}
                id={`survey-check-input-${item.id}`}
              />
              <span>{item.label}</span>
            </label>
            <input
              type="text"
              inputMode="numeric"
              placeholder="mm"
              aria-label={`${item.label} measure`}
              id={`survey-measure-${item.id}`}
              value={item.measureMm}
              onChange={(e) => setSurveyMeasure(item.id, e.target.value)}
            />
          </li>
        ))}
      </ul>

      <label className="cad-field" htmlFor="survey-notes">
        <span>Notes</span>
        <textarea
          id="survey-notes"
          rows={2}
          value={survey.notes}
          onChange={(e) => setSurveyNotes(e.target.value)}
        />
      </label>

      <section
        className="shell-mod-survey-photos"
        id="survey-photos-section"
        aria-label="Survey photos"
      >
        <header className="shell-mod-att-head">
          <h4>Survey photos</h4>
          <p id="survey-photo-honesty">
            {attachmentStorageHonestyNote(storageMode)}
          </p>
        </header>

        <div className="shell-mod-actions">
          <button
            type="button"
            id="btn-survey-attach"
            className="cad-dialog-btn"
            disabled={busy}
            onClick={() => fileRef.current?.click()}
          >
            Attach photos…
          </button>
          <input
            ref={fileRef}
            id="survey-photo-file"
            type="file"
            accept="image/*"
            multiple
            hidden
            onChange={(e) => {
              const list = e.target.files;
              e.target.value = "";
              void onAttach(list);
            }}
          />
        </div>

        {photoMsg ? (
          <p className="cad-dialog-note" id="survey-photo-msg">
            {photoMsg}
          </p>
        ) : null}

        <ul className="shell-mod-photo-list shell-mod-att-list" id="survey-photo-list">
          {survey.photos.length === 0 ? (
            <li className="cad-muted">No survey photos attached.</li>
          ) : (
            survey.photos.map((p) => (
              <li key={p.id} id={`survey-photo-${p.id}`}>
                <SurveyPhotoThumb
                  id={p.id}
                  fileName={p.fileName}
                  blobStored={p.blobStored}
                  mimeType={p.mimeType}
                />
                <div className="shell-mod-att-meta">
                  <strong title={p.fileName}>{p.fileName}</strong>
                  <span>
                    {p.mimeType} · {formatBytes(p.sizeBytes)} ·{" "}
                    {new Date(p.attachedAt).toLocaleString()}
                    {p.blobStored ? "" : " · metadata only"}
                  </span>
                </div>
                <div className="shell-mod-att-row-actions">
                  <button
                    type="button"
                    id={`btn-survey-photo-view-${p.id}`}
                    className="shell-mod-link-btn"
                    disabled={!p.blobStored || busy}
                    onClick={() => void onView(p.id, p.blobStored)}
                  >
                    View
                  </button>
                  <button
                    type="button"
                    id={`btn-survey-photo-remove-${p.id}`}
                    className="shell-mod-link-btn"
                    disabled={busy}
                    onClick={() => void removeSurveyPhoto(p.id)}
                  >
                    Delete
                  </button>
                </div>
              </li>
            ))
          )}
        </ul>
      </section>

      <ProjectAttachmentsSection
        idPrefix="survey-project-att"
        heading="Project files"
        showEmailShare
        includeSurveyInShare
      />
    </div>
  );
}
