# StudioCAD package graph (winnerdesign_app)

**Product entry:** `packages/app-shell` → `main.tsx` → **`CadShell`** (WF chrome).  
**Not mounted:** legacy stub `App.tsx` (Codex workbench). Domain packages are shared with / synced from `WinnerFlexAppCodex/packages/*`.

## Graph

```
@studiocad/app-shell  (CadShell UI)
 ├── @studiocad/shared      types: Project, Room, Cabinet, CatalogArticle, QuoteLine, Result, EntityId
 ├── @studiocad/project     createProjectManager, StudioProject, ProjectWorkspace, .scproj serialize
 ├── @studiocad/pricing     Offer, captureOffer/restoreOffer (workspace slot + QuotePanel later)
 ├── @studiocad/catalog     ProductAccess, catalogJson, demoSeed (CadShell Browser via catalogAccessStore)
 ├── @studiocad/drawing     DocumentModel / SceneGraph (Codex path); CadShell keeps own sceneTypes
 ├── @studiocad/model-io    gltfCodec, staticGltf, soft-edges flags
 └── @studiocad/render-bridge  Cycles/Showcase stubs

@studiocad/project  → @studiocad/shared
@studiocad/pricing  → @studiocad/shared
@studiocad/catalog  → @studiocad/shared
@studiocad/drawing  → @studiocad/shared, @studiocad/model-io
@studiocad/model-io → @studiocad/shared
@studiocad/render-bridge → @studiocad/shared
```

Vite aliases in `packages/app-shell/vite.config.ts` point each `@studiocad/*` at `packages/*/src/index.ts`.

## CadShell wiring (unify step)

| CadShell module | Uses |
| --- | --- |
| `cad/projectStore.ts` | `@studiocad/project` manager + `@studiocad/shared` `Project` / `EntityId` hooks |
| `cad/cadWorkspace.ts` | Embeds CadScene in `ProjectWorkspace` (+ pricing offer stub) for `.scproj` |
| `cad/DesignMenu.tsx` | New / Open / Save / Save As → projectStore |
| `cad/MenuBar.tsx` | Hosts DesignMenu + file inputs (`.scproj` / glTF) |
| `cad/TitleBar.tsx` | Project number + dirty from projectStore |
| `cad/CadShell.tsx` | `ensureProject` + structural dirty sync; Ctrl+S → `.scproj` |
| `cad/projectFile.ts` | `.studiocad.json` autosave / Save As (meta mirrors shared Project) |
| `workspaceSnapshot.ts` | Codex drawing/catalog/offer restore (available; Cad path uses cadWorkspace) |

## Sync policy

Domain package **sources** under `winnerdesign_app/packages/{shared,project,catalog,pricing,model-io,drawing}` were brought in line with `WinnerFlexAppCodex/packages/*` (including `gltfCodec.ts`, `staticGltf.ts`, `offerSnapshot.ts`, `drawingMesh.ts`, `ProjectWorkspace`). CadShell chrome stays; Codex capabilities land as package imports, not via stub App.
