import { build } from "esbuild";
import { copyFileSync, cpSync, mkdirSync } from "node:fs";

mkdirSync("dist", { recursive: true });
const common = { bundle: true, format: "iife", target: "chrome120", logLevel: "info" };
await build({ ...common, entryPoints: ["src/main/entry.ts"], outfile: "dist/main.js" });
await build({ ...common, entryPoints: ["src/isolated/bridge.ts"], outfile: "dist/isolated.js" });
await build({ ...common, entryPoints: ["src/background.ts"], outfile: "dist/background.js" });
copyFileSync("manifest.json", "dist/manifest.json");
cpSync("icons", "dist/icons", { recursive: true });
