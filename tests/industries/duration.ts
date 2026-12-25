const RUNS = 201;

const median = (samples: number[]): number => {
  samples.sort((left, right) => left - right);
  return samples[Math.floor(samples.length / 2)] ?? 0;
};

const report = (scenario: string, milliseconds: number): void => {
  process.stdout.write(`[${scenario}] median ${(milliseconds * 1000).toFixed(1)} µs\n`);
};

/**
 * Runs a scenario many times and prints the median duration. It reports and does not assert, because
 * a time limit would fail on a slow or busy machine.
 */
export const reportDuration = async (
  scenario: string,
  run: () => void | Promise<void>,
): Promise<void> => {
  const samples: number[] = [];

  const sample = async (): Promise<void> => {
    const start = performance.now();
    await run();
    samples.push(performance.now() - start);
  };

  // Each run waits for the previous one, so that they do not overlap.
  await Array.from({ length: RUNS }).reduce<Promise<void>>(async (previous) => {
    await previous;
    await sample();
  }, Promise.resolve());

  report(scenario, median(samples));
};
