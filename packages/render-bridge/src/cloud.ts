/**
 * Cloud gateway + FeatureFlags stubs — docs/specs/cloud-render.md
 * ConnectModule / InitGatewayBasics / InitShowCase360 call-site behaviour only.
 * No credentials, no Sentinel/DRM.
 */

export interface CloudGatewayModule {
  /**
   * Bootstrap cloud services (ConnectModule analogy).
   * @param enable When false, skip (Flex/AppType gate: (AppType & 0x80) == 0).
   */
  connectModule(enable: boolean, startModuleName: string): boolean;
  /** Stub introspection */
  isConnected(): boolean;
  lastStartModuleName(): string | null;
}

export interface CloudGatewayService {
  synchronizeAll?(): Promise<void>;
}

export interface CloudProjectsService {
  isActive(): boolean;
}

export interface CloudAccessFacade {
  getFactory(): unknown;
  getCloudGatewayService(): CloudGatewayService | null;
  getCloudProjectsService(): CloudProjectsService | null;
  getCommandDispatcher(): unknown;
  getCloudShopSettingsService(): unknown;
  cleanup(): void;
}

export interface CloudHttp {
  isConnected(flag: boolean): boolean;
}

export interface ShowcaseClient {
  isInstalled(): boolean;
  hasEgiImport(): boolean;
  hasRoomJsonImport(): boolean;
  cloudHttp(a: boolean, b: boolean): CloudHttp | null;
  cloudUpdateCompanyInfo(): Promise<void>;
}

export interface AppShellCloudHooks {
  /** InitGatewayBasics — Start/End + connectModule */
  initGatewayBasics(appTypeFlags: number, startModuleName: string): void;
  /** EvLateAppInit::InitShowCase360 — skip if AppType & 0x10 */
  initShowcase360(appTypeFlags: number, showcase: ShowcaseClient): void;
  /** Last gateway log lines (stub diagnostics for app-shell). */
  drainGatewayLog(): string[];
}

export interface FeatureFlags {
  setFromCommandLine(raw: string): void;
  isActive(name: string): boolean;
  refresh(): void;
  cleanup(): void;
}

export function createFeatureFlags(): FeatureFlags {
  const flags = new Map<string, boolean>();
  return {
    setFromCommandLine(raw) {
      for (const part of raw.split(/[,\s]+/).filter(Boolean)) {
        const [name, val] = part.split("=");
        if (!name) continue;
        flags.set(name, val === undefined ? true : val !== "0");
      }
    },
    isActive(name) {
      return flags.get(name) === true;
    },
    refresh() {},
    cleanup() {
      flags.clear();
    },
  };
}

/** Alias kept for call-site naming clarity. */
export function createConnectModule(): CloudGatewayModule {
  return createCloudGatewayModule();
}

export function createCloudGatewayModule(): CloudGatewayModule {
  let connected = false;
  let lastName: string | null = null;
  return {
    connectModule(enable, startModuleName) {
      lastName = startModuleName;
      connected = Boolean(enable);
      return connected;
    },
    isConnected() {
      return connected;
    },
    lastStartModuleName() {
      return lastName;
    },
  };
}

export function createCloudAccessFacade(
  gateway = createCloudGatewayModule(),
): CloudAccessFacade {
  let cloudActive = false;
  const projects: CloudProjectsService = {
    isActive() {
      return cloudActive || gateway.isConnected();
    },
  };
  const service: CloudGatewayService = {
    async synchronizeAll() {},
  };
  return {
    getFactory() {
      return null;
    },
    getCloudGatewayService() {
      return service;
    },
    getCloudProjectsService() {
      return projects;
    },
    getCommandDispatcher() {
      return null;
    },
    getCloudShopSettingsService() {
      return null;
    },
    cleanup() {
      cloudActive = false;
      gateway.connectModule(false, gateway.lastStartModuleName() ?? "");
    },
  };
}

export function createAppShellCloudHooks(
  gateway = createCloudGatewayModule(),
): AppShellCloudHooks {
  const log: string[] = [];
  return {
    initGatewayBasics(appTypeFlags, startModuleName) {
      log.push("InitGatewayBasics - Start");
      // Primary site: enable when (AppType & 0x80) == 0
      const enable = (appTypeFlags & 0x80) === 0;
      gateway.connectModule(enable, startModuleName);
      log.push(
        `ConnectModule(${enable}, ${startModuleName}) → ${gateway.isConnected()}`,
      );
      log.push("InitGatewayBasics - End");
    },
    initShowcase360(appTypeFlags, showcase) {
      if (appTypeFlags & 0x10) return;
      if (!showcase.isInstalled()) return;
      const http = showcase.cloudHttp(false, true);
      if (http?.isConnected(false)) {
        void showcase.cloudUpdateCompanyInfo();
      }
      void showcase.hasEgiImport();
      void showcase.hasRoomJsonImport();
      log.push("InitShowCase360 - ready (stub)");
    },
    drainGatewayLog() {
      return log.splice(0, log.length);
    },
  };
}

export function createStubShowcase(): ShowcaseClient {
  return {
    isInstalled() {
      return false;
    },
    hasEgiImport() {
      return false;
    },
    hasRoomJsonImport() {
      return false;
    },
    cloudHttp() {
      return null;
    },
    async cloudUpdateCompanyInfo() {},
  };
}
