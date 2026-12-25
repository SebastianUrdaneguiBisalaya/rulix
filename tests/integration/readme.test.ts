import { describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";

const root = `${import.meta.dir}/../..`;

/** What the examples of each README print, in order. */
const readmes: readonly (readonly [string, readonly string[]])[] = [
  [
    "README.md",
    [
      '[{"type":"discount","params":{"percent":10},"ruleId":"ten-percent-off"}]',
      "enterprise-outage",
      "approved by eligible-household\ntrue",
    ],
  ],
  ["packages/core/README.md", ["1"]],
  ["packages/validation/README.md", ["1 30"]],
  ["packages/errors/README.md", ["INVALID_RULE"]],
];

const run = (command: readonly string[]): string => {
  const result = Bun.spawnSync([...command], { cwd: root });

  expect(result.stdout.toString() + result.stderr.toString()).not.toContain("error");
  expect(result.exitCode).toBe(0);
  return result.stdout.toString().trim();
};

// Requires `bun run build` first: Node.js and `tsc` load the built packages, as a user would.
describe.each(readmes)("%s", (readme, outputs) => {
  test("has examples that type check and run", async () => {
    const markdown = await Bun.file(`${root}/${readme}`).text();
    const examples = [...markdown.matchAll(/```ts\n(.*?)```/gs)].map((match) => match[1] ?? "");
    const folder = mkdtempSync(`${import.meta.dir}/.readme-`);
    const transpiler = new Bun.Transpiler({ loader: "ts" });

    try {
      expect(examples).toHaveLength(outputs.length);

      const printed = await Promise.all(
        examples.map(async (example, index) => {
          const file = `${folder}/example-${index}`;
          await Bun.write(`${file}.mts`, example);
          await Bun.write(`${file}.mjs`, transpiler.transformSync(example));
          run([
            `${root}/node_modules/.bin/tsc`,
            "--ignoreConfig",
            "--noEmit",
            "--strict",
            "--skipLibCheck",
            "--module",
            "nodenext",
            "--target",
            "es2022",
            "--types",
            "node",
            `${file}.mts`,
          ]);
          return run(["node", `${file}.mjs`]);
        }),
      );

      expect(printed).toEqual([...outputs]);
    } finally {
      rmSync(folder, { recursive: true, force: true });
    }
  }, 30_000);
});
