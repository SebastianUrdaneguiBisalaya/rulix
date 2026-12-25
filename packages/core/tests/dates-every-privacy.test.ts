import { describe, expect, test } from "bun:test";

import { createEngine, InvalidDateTimeError, InvalidRuleError, RulixError } from "@rulix/core";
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

const before: Condition = { fact: "date", operator: "before", value: "2026-07-01" };

describe("date and time operators", () => {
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
    "2026-07-01T10:00",
    "10:00",
    "",
    20_260_701,
  ])("reject the fact %p", (date) => {
    const engine = engineFor(before);

    for (const run of [() => engine.evaluate({ date }), () => engine.explain({ date })]) {
      expect(run).toThrow(InvalidDateTimeError);
      expect(run).toThrow(RulixError);
    }
  });

  test("check both sides of valueFrom", () => {
    const expired: Condition = { fact: "today", operator: "after", valueFrom: "expires" };

    expect(holds(expired, { today: "2026-07-02", expires: "2026-07-01" })).toBe(true);
    expect(holds(expired, { today: "2026-07-02" })).toBe(false);
    expect(() => holds(expired, { today: "2026-07-02", expires: "1/7/2026" })).toThrow(
      InvalidDateTimeError,
    );
  });

  test.each(["01/07/2026", "2026-02-30", 2026])("reject the rule value %p", (value) => {
    expect(() => engineFor({ fact: "date", operator: "before", value })).toThrow(InvalidRuleError);
  });
});

const compared = (actual: string, operator: string, value: string): boolean =>
  holds({ fact: "at", operator, value }, { at: actual });

describe("times of day", () => {
  test.each<[string, string, string]>([
    ["00:00", "before", "23:59:59.999999999"],
    ["18:30", "atOrBefore", "18:30:00"],
    ["18:30:00.000000001", "after", "18:30"],
    ["18:30", "atOrAfter", "18:30:00.000"],
  ])("%s is %s %s", (actual, operator, value) => {
    expect(compared(actual, operator, value)).toBe(true);
  });

  test.each(["24:00", "12:60", "12:00:60", "9:00", "09:00Z", "09.00", "09:00:00.1234567890"])(
    "reject %p",
    (at) => {
      expect(() => compared(at, "before", "10:00")).toThrow(InvalidDateTimeError);
      expect(() => compared("10:00", "before", at)).toThrow(InvalidRuleError);
    },
  );
});

describe("dates with times", () => {
  test.each<[string, string, string]>([
    ["2026-06-30T23:59:59", "before", "2026-07-01T00:00"],
    ["2026-07-01T00:00:00Z", "atOrAfter", "2026-06-30T19:00:00-05:00"],
    ["2026-07-01T00:00:00Z", "atOrBefore", "2026-06-30T19:00:00-05:00"],
    ["2026-07-01T00:30:00+01:00", "before", "2026-07-01T00:00:00Z"],
    ["2027-01-01T00:00:00+14:00", "before", "2026-12-31T11:00:00Z"],
    ["2028-03-01T00:00", "after", "2028-02-29T23:59"],
    ["2100-03-01T00:00", "after", "2100-02-28T23:59"],
  ])("%s is %s %s", (actual, operator, value) => {
    expect(compared(actual, operator, value)).toBe(true);
  });

  test("count every day once across months and years", () => {
    const days = Array.from({ length: 1500 }, (_, index) =>
      new Date(Date.UTC(1999, 0, 1 + index)).toISOString().slice(0, 10),
    );

    for (const [index, day] of days.slice(1).entries()) {
      expect(compared(day, "after", days[index] ?? "")).toBe(true);
    }
  });

  test.each([
    "2026-07-01 10:00",
    "2026-07-01T24:00",
    "2026-02-29T10:00",
    "2026-07-01T10:00:00+24:00",
    "2026-07-01T10:00:00+05",
  ])("reject %p", (at) => {
    expect(() => compared("2026-07-01T10:00", "before", at)).toThrow(InvalidRuleError);
  });

  test.each<[string, string]>([
    ["2026-07-01T10:00:00Z", "2026-07-01T10:00:00"],
    ["2026-07-01T10:00:00", "2026-07-01T10:00:00Z"],
    ["2026-07-01", "2026-07-01T10:00"],
  ])("do not compare %s with %s", (at, limit) => {
    expect(() => compared(at, "before", limit)).toThrow(InvalidDateTimeError);
    expect(() =>
      holds({ fact: "at", operator: "before", valueFrom: "limit" }, { at, limit }),
    ).toThrow(InvalidDateTimeError);
  });

  test("do not accept ignoreCase", () => {
    expect(() =>
      engineFor({ fact: "at", operator: "before", value: "10:00", ignoreCase: true }),
    ).toThrow(InvalidRuleError);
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
