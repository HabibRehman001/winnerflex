/**
 * Red-like offline renderer stubs — docs/specs/cloud-render.md
 * Analogy: render.initRED / BuildRedRoot / SaveToRedFormat (no vendor engine).
 */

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

export interface RedJobResult {
  ok: boolean;
  outputFile?: string;
  error?: "deserialize_failed" | "render_failed" | "usage";
  /** Stub trace of pipeline steps taken. */
  steps?: string[];
}

export interface RedJobDriver {
  buildRedRoot(args: RedCliArgs): Promise<void>;
  saveToRedFormat?(path: string): Promise<void>;
  deserializeRenderJobFile(path: string): Promise<unknown>;
}

export interface RedEngineHost {
  printUsage(): string;
  parseArgv(argv: string[]): RedCliArgs;
  /** Job driver — analogy render.initRED(...) */
  initRed(args: RedCliArgs): Promise<RedJobResult>;
}

export function createRedJobDriver(): RedJobDriver {
  return {
    async buildRedRoot(_args) {
      /* BuildRedRoot stub */
    },
    async saveToRedFormat(_path) {
      /* SaveToRedFormat stub */
    },
    async deserializeRenderJobFile(path) {
      // RJB / LWE treated as opaque until a format spec exists
      return { path, stub: true, kind: path.toLowerCase().endsWith(".rjb") ? "rjb" : "lwe" };
    },
  };
}

export function createRedEngineHost(
  driver: RedJobDriver = createRedJobDriver(),
): RedEngineHost {
  return {
    printUsage() {
      return [
        "usage: RedEngine stub [commands] [lweFile…]",
        "  --render [--gpu] [--save] [--saveHdr|--noHdr]",
        "  --output|-o <file>  --renderFolder <dir>  --renderServerDir <dir>",
        "  --visibleRenderWindow  --useRenderMgr",
      ].join("\n");
    },
    parseArgv(argv) {
      const args: RedCliArgs = { commands: [], lweFiles: [] };
      for (let i = 0; i < argv.length; i++) {
        const a = argv[i]!;
        if (a === "--help" || a === "-h") args.commands.push("help");
        else if (a === "--render") args.render = true;
        else if (a === "--gpu") args.gpu = true;
        else if (a === "--save") args.save = true;
        else if (a === "--saveHdr") args.saveHdr = true;
        else if (a === "--noHdr") args.noHdr = true;
        else if (a === "--useRenderMgr") args.useRenderMgr = true;
        else if (a === "--visibleRenderWindow") args.visibleRenderWindow = true;
        else if (a === "--output" || a === "-o") args.outputFile = argv[++i];
        else if (a === "--renderFolder") args.renderFolder = argv[++i];
        else if (a === "--renderServerDir") args.renderServerDir = argv[++i];
        else if (a.endsWith(".lwe") || a.endsWith(".rjb")) args.lweFiles.push(a);
        else args.commands.push(a);
      }
      return args;
    },
    async initRed(args) {
      const steps: string[] = ["render.initRED"];
      if (args.commands.includes("help")) {
        return { ok: false, error: "usage", steps };
      }
      try {
        await driver.buildRedRoot(args);
        steps.push("BuildRedRoot");
        for (const f of args.lweFiles) {
          await driver.deserializeRenderJobFile(f);
          steps.push(`Deserializing:${f}`);
        }
        if (args.render) steps.push("render");
        if (args.save && args.outputFile && driver.saveToRedFormat) {
          await driver.saveToRedFormat(args.outputFile);
          steps.push(args.saveHdr ? "saveHDR" : "SaveToRedFormat");
        }
        return { ok: true, outputFile: args.outputFile, steps };
      } catch {
        return { ok: false, error: "render_failed", steps };
      }
    },
  };
}
