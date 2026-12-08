import { cp, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { packager } from "@electron/packager";
import { flipFuses, FuseV1Options, FuseVersion } from "@electron/fuses";

const root = fileURLToPath(new URL("..", import.meta.url));
const manifest = JSON.parse(await readFile(path.join(root, "package.json"), "utf8"));
const stage = await mkdtemp(path.join(tmpdir(), "studiocad-desktop-"));
try {
  await cp(path.join(root, "packages", "app-shell", "dist"), path.join(stage, "renderer"), { recursive: true });
  await cp(new URL(".", import.meta.url), path.join(stage, "desktop"), {
    recursive: true,
    filter: (source) => !["launch.mjs", "package.mjs"].includes(path.basename(source)),
  });
  await writeFile(path.join(stage, "package.json"), JSON.stringify({
    name: manifest.name,
    productName: "StudioCAD",
    version: manifest.version,
    description: manifest.description,
    main: manifest.main,
  }));
  const bundles = await packager({
    dir: stage,
    out: path.join(root, "build", "desktop"),
    electronVersion: manifest.devDependencies.electron,
    asar: true,
    afterExtract: [async ({ buildPath, platform }) => {
      const executable = platform === "darwin" || platform === "mas"
        ? "Electron.app"
        : platform === "win32" ? "electron.exe" : "electron";
      await flipFuses(path.join(buildPath, executable), {
        version: FuseVersion.V1,
        [FuseV1Options.RunAsNode]: false,
        [FuseV1Options.EnableNodeOptionsEnvironmentVariable]: false,
        [FuseV1Options.EnableNodeCliInspectArguments]: false,
        [FuseV1Options.OnlyLoadAppFromAsar]: true,
      });
    }],
    overwrite: true,
    prune: false,
  });
  for (const bundle of bundles) console.log(`StudioCAD desktop bundle: ${bundle}`);
} finally {
  await rm(stage, { recursive: true, force: true });
}
