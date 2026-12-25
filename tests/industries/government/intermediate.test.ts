/**
 * Government, intermediate: the amount of a traffic fine under the law in force.
 *
 * Problem: the law changes, and a fine is calculated with the rules that were in force on the day of
 * the offence, not on the day it is processed. A citizen who pays early gets a discount.
 *
 * Rules:
 * - Speeding costs 400.00 for offences before 2026-07-01 and 500.00 from that day on.
 * - 50% off when it is paid within 5 days and the driver has no unpaid fines.
 * - A repeat offender, with two or more speeding fines in the last year, gets no discount and a
 *   suspension review.
 *
 * Expected result: the right base amount for the date of the offence, at most one discount, and the
 * same decision every time the same record is evaluated.
 */
import { describe, expect, test } from "bun:test";

import { createEngine } from "@rulix/core";
import type { Condition, Facts } from "@rulix/core";

import { reportDuration } from "../duration";

const speeding: Condition = { fact: "offence.code", operator: "equal", value: "speeding" };
const repeatOffender: Condition = {
  fact: "driver.speedingLastYear",
  operator: "greaterThanOrEqual",
  value: 2,
};

const engine = createEngine({
  rules: [
    {
      id: "speeding-2025",
      priority: 3,
      // Dates in the same ISO 8601 format compare in calendar order.
      when: {
        all: [speeding, { fact: "offence.date", operator: "lessThan", value: "2026-07-01" }],
      },
      then: { type: "base", params: { cents: 40_000 } },
    },
    {
      id: "speeding-2026",
      priority: 3,
      when: {
        all: [
          speeding,
          { fact: "offence.date", operator: "greaterThanOrEqual", value: "2026-07-01" },
        ],
      },
      then: { type: "base", params: { cents: 50_000 } },
    },
    {
      id: "repeat-offender",
      priority: 2,
      when: { all: [speeding, repeatOffender] },
      then: { type: "review" },
    },
    {
      id: "early-payment",
      priority: 1,
      when: {
        all: [
          { fact: "payment.daysAfterNotice", operator: "lessThanOrEqual", value: 5 },
          { fact: "driver.unpaidFines", operator: "equal", value: 0 },
          { not: repeatOffender },
        ],
      },
      then: { type: "discount", params: { percent: 50 } },
    },
  ],
});

const record = (date: string, daysAfterNotice: number, speedingLastYear = 0): Facts => ({
  offence: { code: "speeding", date },
  payment: { daysAfterNotice },
  driver: { unpaidFines: 0, speedingLastYear },
});

const decisionsOf = (facts: Facts): readonly string[] =>
  engine.evaluate(facts).outcomes.map(({ ruleId }) => ruleId);

describe("government, intermediate", () => {
  test.each<[string, Facts, readonly string[]]>([
    ["the last day of the old law", record("2026-06-30", 30), ["speeding-2025"]],
    ["the first day of the new law", record("2026-07-01", 30), ["speeding-2026"]],
    ["an early payment", record("2026-07-01", 5), ["speeding-2026", "early-payment"]],
    ["a repeat offender", record("2026-07-01", 1, 2), ["speeding-2026", "repeat-offender"]],
  ])("decides on %s", (_, facts, expected) => {
    expect(decisionsOf(facts)).toEqual([...expected]);
  });

  test("gives the same decision every time", () => {
    const facts = record("2026-06-30", 3);

    expect(engine.evaluate(facts)).toEqual(engine.evaluate(facts));
  });

  // A date in another format is compared as text, without any error.
  test("misreads a date that is not written like the dates of the rules", () => {
    expect(decisionsOf(record("15/08/2026", 30))).toEqual(["speeding-2025"]);
  });

  test("reports how long it takes to calculate a fine", async () => {
    await reportDuration("government/intermediate: one fine", () => {
      engine.evaluate(record("2026-07-01", 5));
    });
  });
});
