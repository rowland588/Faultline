import { createRequire } from "node:module";
import path from "node:path";
const repo = path.resolve(process.argv[2]);
const require = createRequire(repo + "/package.json");
await require("esbuild").build({
  entryPoints: ["engine.ts"],
  outfile: "engine.mjs",
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node22",
  alias: { LUNA: repo },
  legalComments: "eof",
});
await require("esbuild").build({
  entryPoints: ["calculate.ts"],
  outfile: "device.js",
  bundle: true,
  platform: "browser",
  format: "iife",
  globalName: "Workbook",
  target: "es2022",
  alias: { LUNA: repo },
  legalComments: "eof",
});
