import { describe, expect, test } from "bun:test";

const root = `${import.meta.dir}/../..`;

/** Runs code in Node.js from a package folder, so it loads the built output. */
const runInNode = (packageName: string, inputType: string, code: string): string => {
  const result = Bun.spawnSync(["node", `--input-type=${inputType}`, "--eval", code], {
    cwd: `${root}/packages/${packageName}`,
  });

  expect(result.stderr.toString()).toBe("");
  return result.stdout.toString().trim();
};

// Requires `bun run build` first.
describe.each(["errors", "core", "validation"])("@rulix/%s build", (packageName) => {
  test("loads as an ES module", () => {
    const code = `import { RulixError } from "@rulix/${packageName}"; console.log(new RulixError("x", { code: "INVALID_RULE" }).code);`;

    expect(runInNode(packageName, "module", code)).toBe("INVALID_RULE");
  });

  test("loads as CommonJS", () => {
    const code = `const { RulixError } = require("@rulix/${packageName}"); console.log(new RulixError("x", { code: "INVALID_RULE" }).code);`;

    expect(runInNode(packageName, "commonjs", code)).toBe("INVALID_RULE");
  });
});
