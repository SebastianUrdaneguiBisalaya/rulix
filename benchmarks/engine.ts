import { cpus } from "node:os";

import { createEngine } from "@rulix/core";

import { createRules, facts } from "./rule-sets";

const SIZES = [
  ["small", 10],
  ["medium", 100],
  ["large", 1000],
] as const;

const SAMPLES = 30;
const SAMPLE_MILLISECONDS = 20;

const timeOf = (run: () => void, iterations: number): number => {
  const start = performance.now();

  for (let index = 0; index < iterations; index += 1) {
    run();
  }

  return performance.now() - start;
};

/** Median time of one run, in microseconds, over batches long enough for the timer. */
const measure = (run: () => void): number => {
  let iterations = 1;

  while (timeOf(run, iterations) < SAMPLE_MILLISECONDS) {
    iterations *= 2;
  }

  const samples = Array.from({ length: SAMPLES }, () => timeOf(run, iterations));
  samples.sort((left, right) => left - right);

  return ((samples[Math.floor(SAMPLES / 2)] ?? 0) / iterations) * 1000;
};

const report = (line: string): void => {
  process.stdout.write(`${line}\n`);
};

report(
  `Bun ${Bun.version}, ${process.platform} ${process.arch}, ${cpus()[0]?.model ?? "unknown CPU"}`,
);
report("");
report("| Rule set | Rules | Creation (µs) | Evaluation (µs) |");
report("| --- | ---: | ---: | ---: |");

for (const [name, count] of SIZES) {
  const rules = createRules(count);
  const engine = createEngine({ rules });
  let matches = 0;

  const creation = measure(() => {
    createEngine({ rules });
  });
  const evaluation = measure(() => {
    matches = engine.evaluate(facts).outcomes.length;
  });

  if (matches === 0) {
    throw new RangeError(`The ${name} rule set matched nothing, so it does not measure outcomes`);
  }

  report(`| ${name} | ${count} | ${creation.toFixed(2)} | ${evaluation.toFixed(2)} |`);
}
