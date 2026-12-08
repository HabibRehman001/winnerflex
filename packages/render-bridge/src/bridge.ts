/**
 * Unified render job bridge — docs/specs/cloud-render.md
 * Drives Cycles job-queue stub or Red initRED stub (injectable).
 */

import {
  createEntityId,
  type EntityId,
  type Result,
  ok,
  err,
} from "@studiocad/shared";
import {
  createCyclesEngineHost,
  createCyclesJobQueue,
  createErapiStub,
  type CyclesEngineHost,
  type CyclesJobQueue,
  type Erapi,
} from "./cycles.js";
import {
  createRedEngineHost,
  type RedEngineHost,
} from "./red.js";

export interface RenderJobRequest {
  engine: "cycles" | "red";
  scenePath: string;
  outputPath: string;
  tempFolder?: string;
}

export interface RenderJobHandle {
  id: EntityId;
  status: "queued" | "running" | "done" | "failed" | "stub";
  message: string;
  engine: "cycles" | "red";
  /** Engine-specific correlation (Cycles queue id, etc.). */
  engineJobId?: string;
}

export interface RenderBridge {
  startJob(req: RenderJobRequest): Promise<Result<RenderJobHandle>>;
  poll(id: EntityId): RenderJobHandle | undefined;
  listJobs(): RenderJobHandle[];
}

export type RenderBridgeDeps = {
  cyclesHost?: CyclesEngineHost;
  cyclesQueue?: CyclesJobQueue;
  erapi?: Erapi;
  redHost?: RedEngineHost;
};

export function createRenderBridge(deps: RenderBridgeDeps = {}): RenderBridge {
  const jobs = new Map<EntityId, RenderJobHandle>();
  const cyclesHost = deps.cyclesHost ?? createCyclesEngineHost();
  const cyclesQueue = deps.cyclesQueue ?? createCyclesJobQueue();
  const erapi = deps.erapi ?? createErapiStub();
  const redHost = deps.redHost ?? createRedEngineHost();

  return {
    async startJob(req) {
      if (!req.scenePath || !req.outputPath) {
        return err("scenePath and outputPath are required");
      }
      const id = createEntityId();

      if (req.engine === "cycles") {
        const queued = cyclesQueue.enqueue(req.scenePath, req.outputPath);
        const handle: RenderJobHandle = {
          id,
          engine: "cycles",
          status: "queued",
          message: queued.message,
          engineJobId: queued.id,
        };
        jobs.set(id, handle);
        try {
          const done = await cyclesQueue.runNext(cyclesHost, erapi);
          if (done) {
            handle.status = done.status === "done" ? "done" : "failed";
            handle.message = done.message;
            handle.engineJobId = done.id;
          }
        } catch (e) {
          handle.status = "failed";
          handle.message = e instanceof Error ? e.message : "cycles stub failed";
        }
        return ok(handle);
      }

      // Red path — initRED with scene as opaque LWE/RJB input
      const handle: RenderJobHandle = {
        id,
        engine: "red",
        status: "running",
        message: "render.initRED (stub)",
      };
      jobs.set(id, handle);
      const result = await redHost.initRed({
        commands: [],
        lweFiles: [req.scenePath],
        render: true,
        save: true,
        outputFile: req.outputPath,
        renderFolder: req.tempFolder,
      });
      handle.status = result.ok ? "done" : "failed";
      handle.message = result.ok
        ? `Red stub ok → ${result.outputFile ?? req.outputPath} [${(result.steps ?? []).join(" → ")}]`
        : `Red stub ${result.error ?? "failed"}`;
      return ok(handle);
    },
    poll(id) {
      return jobs.get(id);
    },
    listJobs() {
      return [...jobs.values()];
    },
  };
}
