import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import electron from "electron";
import { createServer } from "vite";

const root = fileURLToPath(new URL("..", import.meta.url));
const args = process.argv.slice(2);
const dev = args[0] === "--dev";
const env = { ...process.env };
delete env.ELECTRON_RUN_AS_NODE;
delete env.STUDIOCAD_DESKTOP_DEV_URL;

let server;
try {
  if (dev) {
    args.shift();
    server = await createServer({
      root: fileURLToPath(new URL("../packages/app-shell", import.meta.url)),
      server: { host: "127.0.0.1", port: 5175 },
    });
    await server.listen();
    env.STUDIOCAD_DESKTOP_DEV_URL = server.resolvedUrls.local[0];
    console.log(`StudioCAD desktop renderer: ${env.STUDIOCAD_DESKTOP_DEV_URL}`);
  }
  const child = spawn(electron, [root, ...args], { stdio: "inherit", env });
  for (const signal of ["SIGINT", "SIGTERM"]) {
    process.once(signal, () => child.kill(signal));
  }
  process.exitCode = await new Promise((resolve, reject) => {
    child.once("error", reject);
    child.once("exit", (code, signal) => resolve(code ?? (signal === "SIGINT" ? 130 : 1)));
  });
} finally {
  await server?.close();
}
