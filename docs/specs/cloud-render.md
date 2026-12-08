# Spec: Cloud gateway + render bridges (Cycles ERAPI, Red initRED)

**Package:** `packages/render-bridge` (+ thin hooks in `packages/app-shell`)  
**Product:** StudioCAD clean-room  
**Status:** Stub interfaces — behavioural surface from RE; **no** vendor engine embedding  
**Finish note:** Spec authored **2026-11-25 00:24 PKT**

---

## Purpose

Define clean-room stubs for:

1. Cloud gateway module connect / Showcase-style late init (call-site behaviour only).
2. External **Cycles**-like path tracer driven by named pipes + an ERAPI-shaped render API.
3. External **Red**-like offline renderer driven by CLI job args (`initRED`).

StudioCAD must compile and run **without** real cloud credentials or proprietary engines; adapters are injectable fakes.

**Out of scope:** license / Sentinel / FeatureFlags DRM — FeatureFlags may be a simple string map stub only.

---

## Public interfaces (TypeScript)

### Cloud / gateway

```ts
export interface CloudGatewayModule {
  /**
   * Bootstrap cloud services.
   * @param enable When false, skip (Flex/AppType gate analogy: (AppType & 0x80) == 0).
   * @param startModuleName From GetStartModuleName().
   */
  connectModule(enable: boolean, startModuleName: string): boolean;
}

export interface CloudAccessFacade {
  getFactory(): unknown;
  getCloudGatewayService(): CloudGatewayService | null;
  getCloudProjectsService(): CloudProjectsService | null;
  getCommandDispatcher(): unknown;
  getCloudShopSettingsService(): unknown;
  cleanup(): void;
}

export interface CloudGatewayService {
  /* shop sync, UI open, etc. — stub */
  synchronizeAll?(): Promise<void>;
}

export interface CloudProjectsService {
  isActive(): boolean;
}

export interface ShowcaseClient {
  isInstalled(): boolean;
  hasEgiImport(): boolean;
  hasRoomJsonImport(): boolean;
  cloudHttp(a: boolean, b: boolean): CloudHttp | null;
  cloudUpdateCompanyInfo(): Promise<void>;
}

export interface CloudHttp {
  isConnected(flag: boolean): boolean;
}

export interface AppShellCloudHooks {
  /** InitGatewayBasics — logs Start/End; calls connectModule */
  initGatewayBasics(appTypeFlags: number, startModuleName: string): void;
  /** EvLateAppInit::InitShowCase360 analogy — skip if AppType & 0x10 */
  initShowcase360(appTypeFlags: number, showcase: ShowcaseClient): void;
}

/** Optional feature-flag stub (not DRM) */
export interface FeatureFlags {
  setFromCommandLine(raw: string): void;
  isActive(name: string): boolean;
  refresh(): void;
  cleanup(): void;
}
```

### Cycles-like render process

```ts
export interface CyclesLaunchArgs {
  callerProcId: number;
  commandPipeName: string;
  heartBeatPipeName: string;
  externalRendererPath: string;
  mode: string;
  regAppName: string;
  tempFolder: string;
}

export type CyclesCommand =
  | "StartRendering"
  | "PauseRendering"
  | "StopRendering"
  | "postprocess"
  | "NoCommand";

export interface CyclesEngineHost {
  parseCommandLine(argv: string[]): CyclesLaunchArgs;
  setupNamedPipes(args: CyclesLaunchArgs): Promise<PipePair>;
  startHeartbeat(pipe: HeartbeatPipe): void;
  startCommandSniffer(pipe: CommandPipe, onCmd: (c: CyclesCommand) => void): void;
  startRendering(job: ErapiRenderJob): Promise<void>;
}

export interface PipePair {
  heartbeat: HeartbeatPipe;
  command: CommandPipe;
}

export interface HeartbeatPipe {
  /** Write 8-byte ticks */
  writeTick(buf: Uint8Array): void;
}

export interface CommandPipe {
  readCommand(): Promise<CyclesCommand | null>;
}

/** ERAPI-shaped stub — names only; empty implementations */
export interface Erapi {
  init(): void;
  setLoggingFolder(path: string): void;
  setDumpFolder(path: string): void;
  worldCreate(): ErapiWorld;
}

export interface ErapiWorld {
  createView(): ErapiView;
  createLight(desc: unknown): ErapiLight;
  createItem(desc: unknown): ErapiItem;
}

export interface ErapiView {
  setRenderMode(mode: number): void;
  setSize(w: number, h: number): void;
  setCamera(cam: unknown): void;
  setEnvironment(env: unknown): void;
  setIgnoreSuppliedNormalsAndTangents(v: boolean): void;
  startRender(): void;
  stopRender(): void;
}

export interface ErapiLight { id: string }
export interface ErapiItem {
  addLight(light: ErapiLight): void;
}

export interface ErapiRenderJob {
  world: ErapiWorld;
  view: ErapiView;
  /** Registry analogy: Software\…\Setup\PhotoRendering */
  settings?: Record<string, string>;
}

export interface StatusPoster {
  postStatusToHost(msg: string): void;
}
```

### Red-like offline renderer

```ts
export interface RedCliArgs {
  commands: string[];
  lweFiles: string[];
  visibleRenderWindow?: boolean;
  gpu?: boolean;
  render?: boolean;
  renderFolder?: string;
  renderServerDir?: string;
  save?: boolean;
  saveHdr?: boolean;
  noHdr?: boolean;
  useRenderMgr?: boolean;
  outputFile?: string;
}

export interface RedEngineHost {
  printUsage(): string;
  parseArgv(argv: string[]): RedCliArgs;
  /** Job driver — analogy render.initRED(...) */
  initRed(args: RedCliArgs): Promise<RedJobResult>;
}

export interface RedJobResult {
  ok: boolean;
  outputFile?: string;
  error?: "deserialize_failed" | "render_failed" | "usage";
}

export interface RedJobDriver {
  buildRedRoot(args: RedCliArgs): Promise<void>;
  saveToRedFormat?(path: string): Promise<void>;
  deserializeRenderJobFile(path: string): Promise<unknown>;
}
```

---

## Data models

| Concept | Notes |
| --- | --- |
| ConnectModule | `bool connectModule(bool enable, string startModuleName)` — two host call sites + IAT thunk |
| AppType gates | Showcase skip if `(appType & 0x10)`; ConnectModule enable often `(appType & 0x80) == 0` |
| Cycles mandatory CLI keys | callerProcId, commandPipeName, heartBeatPipeName, externalRendererPath, mode, regAppName, tempFolder |
| Heartbeat | 8-byte `WriteFile` ticks |
| Command tokens | StartRendering / PauseRendering / StopRendering / postprocess / NoCommand |
| ERAPI call order | Init → folders → World_Create → CreateView → SetRenderMode/Size/Camera → lights/items → environment → StartRender |
| Red pipeline markers | `render.initRED`, `BuildRedRoot`, `SaveToRedFormat`, RJB deserialize, HDR save flags |
| Logs / RSC | `\Logs\RedEngineLogFiles\`, `\RSC\Render_*` (StudioCAD may remap paths) |

---

## Sequence notes

### Gateway basics

```
initGatewayBasics(appType, name):
  log "InitGatewayBasics - Start"
  connectModule((appType & 0x80) == 0, name)   // or connectModule(false, name) on alt site
  log "InitGatewayBasics - End"
```

### Showcase late init

```
initShowcase360(appType, showcase):
  if appType & 0x10: return
  if !showcase.isInstalled(): return
  http = showcase.cloudHttp(false, true)
  if http?.isConnected(false): showcase.cloudUpdateCompanyInfo()
  if showcase.hasEgiImport(): wire EgiImportWebService.cloudHttp(false, true)
  if showcase.hasRoomJsonImport(): wire RoomJsonImport…
  mark showcase ready
```

### Cycles process

```
main:
  Gdiplus/PPAPI defaults (optional stubs)
  args = parseCommandLine(argv)   // all keys mandatory
  pipes = setupNamedPipes(args)
  spawn heartbeat writer
  spawn command sniffer
  on StartRendering → startRendering(erapiJob)
  post status to host
```

### Red process

```
main(argc, argv):
  if need help → printUsage
  args = parseArgv
  initRed(args) → BuildRedRoot / deserialize job / render / save
```

---

## RE evidence links

| Artifact | Role |
| --- | --- |
| `iso_re_artifacts/BINARY_RE_CLOUD_RENDER.md` | Domain report |
| `…/ghidra_out/Winner_pseudo_InitGatewayBasics.c` / `ConnectModule_0x5f66eb.c` / `_0x5f9c96.c` | ConnectModule sites |
| `…/ghidra_out/Winner_pseudo_InitShowCase360_site.c` | Showcase init |
| `…/ghidra_out/Winner_pseudo_FeatureFlags_cmd_site_cloud.c` | `/FeatureFlags:` CLI |
| `…/ghidra_out/Cycles_pseudo_{user_main,ParseCommandLine,SetupNamedPipes,Heartbeat,CommandSniffer,StartRenderingERAPI}.c` | Cycles path |
| `…/ghidra_out/Red_pseudo_{user_main,usage,render_initRED}.c` | Red path |
| Citations | ConnectModule sites `0x5f66eb`, `0x5f9c96`; Cycles StartRendering `FUN_1400f8db0`; Red initRED `FUN_004154a0` |

---

## Open unknowns

1. Full command-dispatch after CommandSniffer beyond token strings.
2. Bodies of `CloudAccess_Module.dll` / Shared FeatureFlags (EXE is call-site only) — keep stubs.
3. Exact 8-byte heartbeat payload layout.
4. ERAPI mesh/material upload details inside StartRendering (~56 KB body) — stub at API boundary.
5. Red RJB / LWE file formats — treat as opaque job blobs until a separate format spec exists.
6. PPAPI post-process parameters — optional later.
