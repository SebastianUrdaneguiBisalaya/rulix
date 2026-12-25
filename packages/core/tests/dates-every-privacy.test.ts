import { describe, expect, test } from "bun:test";

import { createEngine, InvalidDateError, InvalidRuleError, RulixError } from "@rulix/core";
import type { Condition, Facts } from "@rulix/core";

const engineFor = (when: Condition) =>
  createEngine({ rules: [{ id: "rule", when, then: { type: "x" } }] });

/** Evaluates a condition and checks that `explain` agrees with `evaluate`. */
const holds = (when: Condition, facts: Facts): boolean => {
  const engine = engineFor(when);
  const matched = engine.evaluate(facts).outcomes.length === 1;

  expect(engine.explain(facts).explanation[0]?.matched).toBe(matched);
  return matched;
};

const before: Condition = { fact: "date", operator: "dateBefore", value: "2026-07-01" };

describe("date operators", () => {
  test("compare calendar dates, and do not match a missing one", () => {
    expect(holds(before, { date: "2026-06-30" })).toBe(true);
    expect(holds(before, { date: "2028-02-29" })).toBe(false);
    expect(holds(before, {})).toBe(false);
    expect(holds(before, { date: null })).toBe(false);
  });

  test.each([
    "15/08/2026",
    "2026-7-1",
    "2026-02-29",
    "1900-02-29",
    "2026-13-01",
    "2026-04-31",
    "2026-01-00",
    "2026-07-01T10:00:00Z",
    "",
    20_260_701,
  ])("reject the fact %p", (date) => {
    const engine = engineFor(before);

    for (const run of [() => engine.evaluate({ date }), () => engine.explain({ date })]) {
      expect(run).toThrow(InvalidDateError);
      expect(run).toThrow(RulixError);
    }
  });

  test("check both sides of valueFrom", () => {
    const expired: Condition = { fact: "today", operator: "dateAfter", valueFrom: "expires" };

    expect(holds(expired, { today: "2026-07-02", expires: "2026-07-01" })).toBe(true);
    expect(holds(expired, { today: "2026-07-02" })).toBe(false);
    expect(() => holds(expired, { today: "2026-07-02", expires: "1/7/2026" })).toThrow(
      InvalidDateError,
    );
  });

  test.each(["01/07/2026", "2026-02-30", 2026])("reject the rule value %p", (value) => {
    expect(() => engineFor({ fact: "date", operator: "dateBefore", value })).toThrow(
      InvalidRuleError,
    );
  });
});

describe("every", () => {
  const verified: Condition = {
    every: "members",
    where: { fact: "verified", operator: "equal", value: true },
  };

  test("needs a list with items that all meet the condition", () => {
    expect(holds(verified, { members: [{ verified: true }, { verified: true }] })).toBe(true);
    expect(holds(verified, { members: [{ verified: true }, {}] })).toBe(false);
    expect(holds(verified, { members: [] })).toBe(false);
    expect(holds(verified, {})).toBe(false);
    expect(holds(verified, { members: "all" })).toBe(false);
    expect(holds(verified, { members: [{ verified: true }, null] })).toBe(false);
  });

  test("explains the items up to the first that fails", () => {
    const { explanation } = engineFor(verified).explain({
      members: [{ verified: true }, { verified: false }, { verified: true }],
    });

    expect(explanation[0]?.condition).toMatchObject({
      result: false,
      every: "members",
      items: [{ index: 0 }, { index: 1 }],
    });
    expect(explanation[0]?.condition).toHaveProperty("items.length", 2);
  });

  test("is checked when the engine is created", () => {
    expect(() => engineFor({ every: "", where: { all: [] } })).toThrow(InvalidRuleError);
  });
});

describe("omitFactValues", () => {
  const engine = engineFor({
    all: [
      { fact: "name", operator: "equal", value: "Ana" },
      { fact: "income", operator: "lessThan", valueFrom: "limit" },
      { not: { any: [{ fact: "debt", operator: "greaterThan", value: 0 }] } },
      { some: "members", where: { fact: "age", operator: "lessThan", value: 18 } },
      { every: "members", where: { fact: "age", operator: "lessThan", value: 90 } },
    ],
  });
  const facts: Facts = {
    name: "Ana",
    income: 1234,
    limit: 5678,
    debt: -4321,
    members: [{ age: 7 }],
  };

  test("leaves out every value read from the facts, at any depth", () => {
    const omitted = JSON.stringify(engine.explain(facts, { omitFactValues: true }));

    expect(omitted).not.toMatch(/"actual"|"expected"|1234|5678|4321/u);
    // What is written in the rule is not personal data of the facts.
    expect(omitted).toContain('"value":"Ana"');
  });

  test("keeps the same results", () => {
    const omitted = engine.explain(facts, { omitFactValues: true });
    const complete = engine.explain(facts);

    expect(omitted.outcomes).toEqual(complete.outcomes);
    expect(omitted.explanation.map(({ matched }) => matched)).toEqual([true]);
    expect(JSON.stringify(complete)).toContain('"actual":1234');
  });
});
