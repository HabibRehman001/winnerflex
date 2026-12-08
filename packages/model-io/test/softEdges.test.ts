import assert from "node:assert/strict";
import { test } from "node:test";
import {
  buildModelConverterCmdLine, createInProcessModelConverterCli, createModelApi, SOFT_EDGES_BIT,
} from "../src/index.js";

test("passes the SketchUp soft-edge bit to both operations and emits the CLI flag", async () => {
  const received: number[] = [];
  const cli = createInProcessModelConverterCli(() => ({
    ...createModelApi(),
    modelRead(_model, _path, options) {
      received.push(options?.flags ?? 0);
      return true;
    },
    modelWrite(_model, _path, options) {
      received.push(options?.flags ?? 0);
      return true;
    },
  }));
  const result = await cli.convert({ inPath: "input.skp", outPath: "out.gltf", flags: "S" });
  assert.equal(result.exitCode, 0);
  assert.deepEqual(received, [SOFT_EDGES_BIT, SOFT_EDGES_BIT]);
  const cmd = buildModelConverterCmdLine("ModelConverter.exe", "input file.skp", "out.gltf", { softEdges: true });
  assert.match(cmd, /\/flags:S/);
});
