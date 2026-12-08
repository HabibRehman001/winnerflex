/**
 * Project persistence (clean-room).
 * Spec: docs/specs/project-pricing.md
 * RE: iso_re_artifacts/BINARY_RE_WINPRJ_WINPRICE.md
 */

export type {
  StudioProject,
  ProjectChunkName,
  ProjectRef,
  OpenModeFlags,
  ProjectSession,
  MilieuAlternative,
  QuotationHeader,
  SaveResult,
  CloseResult,
  ProjectManager,
  ProjectGltfSummaryLink,
  ProjectWorkspace,
} from "./projectManager.js";

export {
  createProjectManager,
  PROJECT_SCHEMA_VERSION,
  makeProjectFileName,
  makeLegacyPrjFileName,
  markProjectDirty,
  attachGltfSummaryToProject,
  detachGltfSummaryFromProject,
  detachAllGltfSummariesFromProject,
  setAlternativeWorkspace,
  getAlternativeWorkspace,
  addProjectAlternative,
  duplicateProjectAlternative,
  renameProjectAlternative,
  removeProjectAlternative,
} from "./projectManager.js";

export type { ProjectStream, Chunk } from "./stream.js";
export { createProjectStream, PROJECT_CHUNK_NAMES } from "./stream.js";
