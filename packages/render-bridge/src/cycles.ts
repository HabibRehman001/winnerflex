/**
 * Cycles-like host + in-memory job queue stubs — docs/specs/cloud-render.md
 */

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

export interface HeartbeatPipe {
  writeTick(buf: Uint8Array): void;
}

export interface CommandPipe {
  readCommand(): Promise<CyclesCommand | null>;
  /** Stub helper — inject a command for the sniffer / queue. */
  pushCommand?(cmd: CyclesCommand): void;
}

export interface PipePair {
  heartbeat: HeartbeatPipe;
  command: CommandPipe;
}

export interface ErapiLight {
  id: string;
}
export interface ErapiItem {
  addLight(light: ErapiLight): void;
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
export interface ErapiWorld {
  createView(): ErapiView;
  createLight(desc: unknown): ErapiLight;
  createItem(desc: unknown): ErapiItem;
}
export interface Erapi {
  init(): void;
  setLoggingFolder(path: string): void;
  setDumpFolder(path: string): void;
  worldCreate(): ErapiWorld;
}
export interface ErapiRenderJob {
  world: ErapiWorld;
  view: ErapiView;
  settings?: Record<string, string>;
}

export interface CyclesEngineHost {
  parseCommandLine(argv: string[]): CyclesLaunchArgs;
  setupNamedPipes(args: CyclesLaunchArgs): Promise<PipePair>;
  startHeartbeat(pipe: HeartbeatPipe): void;
  startCommandSniffer(
    pipe: CommandPipe,
    onCmd: (c: CyclesCommand) => void,
  ): void;
  startRendering(job: ErapiRenderJob): Promise<void>;
}

/** In-memory Cycles job queue (clean-room — no real pipes/process). */
export interface CyclesJobQueueEntry {
  id: string;
  scenePath: string;
  outputPath: string;
  status: "queued" | "running" | "done" | "failed";
  lastCommand?: CyclesCommand;
  message: string;
}

export interface CyclesJobQueue {
  enqueue(scenePath: string, outputPath: string): CyclesJobQueueEntry;
  poll(id: string): CyclesJobQueueEntry | undefined;
  list(): CyclesJobQueueEntry[];
  /** Drive StartRendering stub via host + ERAPI. */
  runNext(host: CyclesEngineHost, erapi: Erapi): Promise<CyclesJobQueueEntry | undefined>;
}

const MANDATORY = [
  "callerProcId",
  "commandPipeName",
  "heartBeatPipeName",
  "externalRendererPath",
  "mode",
  "regAppName",
  "tempFolder",
] as const;

export function createErapiStub(): Erapi {
  return {
    init() {},
    setLoggingFolder(_path) {},
    setDumpFolder(_path) {},
    worldCreate() {
      return {
        createView() {
          return {
            setRenderMode() {},
            setSize() {},
            setCamera() {},
            setEnvironment() {},
            setIgnoreSuppliedNormalsAndTangents() {},
            startRender() {},
            stopRender() {},
          };
        },
        createLight() {
          return { id: "light-stub" };
        },
        createItem() {
          return {
            addLight() {},
          };
        },
      };
    },
  };
}

export function createCyclesJobQueue(): CyclesJobQueue {
  const jobs: CyclesJobQueueEntry[] = [];
  let seq = 0;

  return {
    enqueue(scenePath, outputPath) {
      const entry: CyclesJobQueueEntry = {
        id: `cycles-job-${++seq}`,
        scenePath,
        outputPath,
        status: "queued",
        message: "queued (stub)",
      };
      jobs.push(entry);
      return entry;
    },
    poll(id) {
      return jobs.find((j) => j.id === id);
    },
    list() {
      return [...jobs];
    },
    async runNext(host, erapi) {
      const entry = jobs.find((j) => j.status === "queued");
      if (!entry) return undefined;

      entry.status = "running";
      entry.message = "StartRendering (ERAPI stub)";
      entry.lastCommand = "StartRendering";

      const args = host.parseCommandLine([
        `callerProcId=1`,
        `commandPipeName=\\\\.\\pipe\\StudioCAD-cmd`,
        `heartBeatPipeName=\\\\.\\pipe\\StudioCAD-hb`,
        `externalRendererPath=CyclesEngine.stub`,
        `mode=offline`,
        `regAppName=StudioCAD`,
        `tempFolder=${entry.outputPath}`,
      ]);
      const pipes = await host.setupNamedPipes(args);
      host.startHeartbeat(pipes.heartbeat);
      pipes.command.pushCommand?.("StartRendering");
      host.startCommandSniffer(pipes.command, (c) => {
        entry.lastCommand = c;
      });

      erapi.init();
      erapi.setLoggingFolder(args.tempFolder);
      erapi.setDumpFolder(args.tempFolder);
      const world = erapi.worldCreate();
      const view = world.createView();
      view.setRenderMode(0);
      view.setSize(1280, 720);
      view.setCamera({});
      view.setEnvironment({});
      view.setIgnoreSuppliedNormalsAndTangents(false);
      await host.startRendering({ world, view, settings: { scene: entry.scenePath } });

      entry.status = "done";
      entry.message = `Cycles stub done → ${entry.outputPath}`;
      return entry;
    },
  };
}

export function createCyclesEngineHost(): CyclesEngineHost {
  return {
    parseCommandLine(argv) {
      const map = new Map<string, string>();
      for (const a of argv) {
        const m =
          /^\/?([A-Za-z]+)=(.*)$/.exec(a) ?? /^--([A-Za-z]+)=(.*)$/.exec(a);
        if (m) map.set(m[1]!, m[2]!);
      }
      for (const key of MANDATORY) {
        if (!map.has(key)) {
          throw new Error(`Missing Cycles CLI key: ${key}`);
        }
      }
      return {
        callerProcId: Number(map.get("callerProcId")),
        commandPipeName: map.get("commandPipeName")!,
        heartBeatPipeName: map.get("heartBeatPipeName")!,
        externalRendererPath: map.get("externalRendererPath")!,
        mode: map.get("mode")!,
        regAppName: map.get("regAppName")!,
        tempFolder: map.get("tempFolder")!,
      };
    },
    async setupNamedPipes(args) {
      const ticks: Uint8Array[] = [];
      const pending: CyclesCommand[] = [];
      void args;
      return {
        heartbeat: {
          writeTick(buf) {
            ticks.push(buf.slice(0, 8));
          },
        },
        command: {
          pushCommand(cmd) {
            pending.push(cmd);
          },
          async readCommand() {
            return pending.shift() ?? null;
          },
        },
      };
    },
    startHeartbeat(pipe) {
      pipe.writeTick(new Uint8Array(8));
    },
    startCommandSniffer(pipe, onCmd) {
      void pipe.readCommand().then((c) => {
        if (c) onCmd(c);
      });
    },
    async startRendering(job) {
      job.view.startRender();
    },
  };
}
