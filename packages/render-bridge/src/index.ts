/**
 * Cloud / offline render bridge stubs (clean-room).
 * Spec: docs/specs/cloud-render.md
 */

export type {
  RenderJobRequest,
  RenderJobHandle,
  RenderBridge,
  RenderBridgeDeps,
} from "./bridge.js";
export { createRenderBridge } from "./bridge.js";

export type {
  CloudGatewayModule,
  CloudAccessFacade,
  CloudGatewayService,
  CloudProjectsService,
  ShowcaseClient,
  CloudHttp,
  AppShellCloudHooks,
  FeatureFlags,
} from "./cloud.js";
export {
  createFeatureFlags,
  createCloudGatewayModule,
  createConnectModule,
  createCloudAccessFacade,
  createAppShellCloudHooks,
  createStubShowcase,
} from "./cloud.js";

export type {
  CyclesLaunchArgs,
  CyclesCommand,
  CyclesEngineHost,
  CyclesJobQueue,
  CyclesJobQueueEntry,
  Erapi,
  ErapiRenderJob,
  PipePair,
} from "./cycles.js";
export {
  createCyclesEngineHost,
  createCyclesJobQueue,
  createErapiStub,
} from "./cycles.js";

export type {
  RedCliArgs,
  RedEngineHost,
  RedJobResult,
  RedJobDriver,
} from "./red.js";
export { createRedEngineHost, createRedJobDriver } from "./red.js";
