import { defineConfig } from "tsdown";

/** Shared build, applied to every package in the workspace. */
export default defineConfig({
  workspace: "packages/*",
  entry: ["src/index.ts"],
  format: ["esm", "cjs"],
  platform: "neutral",
  target: "es2022",
  dts: true,
  clean: true,
});
