import { describe, expect, test } from "bun:test";

import { ActionFailedError, createEngine, InvalidRuleError } from "@rulix/core";
import type { Action, Condition, Facts, Rule } from "@rulix/core";

const engineFor = (when: Condition) =>
  createEngine({ rules: [{ id: "rule", when, then: { type: "x" } }] });

/** Evaluates a condition and checks that `explain` agrees with `evaluate`. */
const holds = (when: Condition, facts: Facts): boolean => {
  const engine = engineFor(when);
  const matched = engine.evaluate(facts).outcomes.length === 1;

  expect(engine.explain(facts).explanation[0]?.matched).toBe(matched);
  return matched;
};

const rejects = (key: string, value: object | string | number | boolean): void => {
  const rule: Rule = { id: "rule", when: { all: [] }, then: { type: "x" } };
  Reflect.set(rule, key, value);

  expect(() => createEngine({ rules: [rule] })).toThrow(InvalidRuleError);
};

const cart = (...lines: readonly Facts[]): Facts => ({ cart: { lines } });

const rule = (id: string, priority: number, group?: string): Rule => ({
  id,
  priority,
  ...(group === undefined ? {} : { group }),
  when: { fact: `match.${id}`, operator: "notEqual", value: false },
  then: { type: "x" },
});

describe("some", () => {
  const manyDrinks: Condition = {
    some: "cart.lines",
    where: {
      all: [
        { fact: "category", operator: "equal", value: "drinks" },
        { fact: "quantity", operator: "greaterThanOrEqual", value: 3 },
      ],
    },
  };

  test("needs one item that meets the whole condition", () => {
    const fewDrinks = { category: "drinks", quantity: 1 };
    const manyFruits = { category: "fruit", quantity: 9 };

    expect(holds(manyDrinks, cart(fewDrinks, manyFruits))).toBe(false);
    expect(holds(manyDrinks, cart(fewDrinks, { category: "drinks", quantity: 3 }))).toBe(true);
  });

  test("does not hold without a list of objects", () => {
    const anything: Condition = { some: "list", where: { all: [] } };

    expect(holds(anything, {})).toBe(false);
    expect(holds(anything, { list: "text" })).toBe(false);
    expect(holds(anything, { list: [] })).toBe(false);
    expect(holds(anything, { list: [1, null, ["a"]] })).toBe(false);
    expect(holds(anything, { list: [1, {}] })).toBe(true);
  });

  test("can be nested, with paths that start at each item", () => {
    const nested: Condition = {
      some: "orders",
      where: { some: "lines", where: { fact: "sku", operator: "equal", value: "B" } },
    };

    expect(holds(nested, { orders: [{ lines: [{ sku: "A" }] }, { lines: [{ sku: "B" }] }] })).toBe(
      true,
    );
    expect(holds(nested, { orders: [{ lines: [] }], sku: "B" })).toBe(false);
  });

  test("explains the items up to the one that settles it", () => {
    const where: Condition = { fact: "ok", operator: "equal", value: true };
    const { explanation } = engineFor({ some: "list", where }).explain({
      list: ["skipped", { ok: false }, { ok: true }, { ok: true }],
    });

    expect(explanation[0]?.condition).toStrictEqual({
      result: true,
      some: "list",
      items: [
        { index: 1, condition: { ...where, result: false, actual: false } },
        { index: 2, condition: { ...where, result: true, actual: true } },
      ],
    });
  });

  test("is checked when the engine is created", () => {
    rejects("when", { some: "", where: { all: [] } });
    rejects("when", { some: "a.__proto__", where: { all: [] } });
    rejects("when", { some: "list" });
    rejects("when", { some: "list", where: { all: [] }, all: [] });
  });
});

describe("valueFrom", () => {
  const overBudget: Condition = { fact: "total", operator: "greaterThan", valueFrom: "budget.max" };

  test("compares two facts", () => {
    expect(holds(overBudget, { total: 11, budget: { max: 10 } })).toBe(true);
    expect(holds(overBudget, { total: 10, budget: { max: 10 } })).toBe(false);
  });

  test("defines what happens when the other fact is missing", () => {
    expect(holds(overBudget, { total: 11 })).toBe(false);
    expect(holds({ fact: "a", operator: "equal", valueFrom: "b" }, {})).toBe(false);
    expect(holds({ fact: "a", operator: "notEqual", valueFrom: "b" }, { a: 1 })).toBe(true);
    expect(holds({ fact: "a", operator: "notIn", valueFrom: "b" }, { a: 1 })).toBe(true);
  });

  test("explains both values", () => {
    const { explanation } = engineFor(overBudget).explain({ total: 11, budget: { max: 10 } });

    expect(explanation[0]?.condition).toStrictEqual({
      ...overBudget,
      result: true,
      actual: 11,
      expected: 10,
    });
  });

  test("is checked when the engine is created", () => {
    rejects("when", { fact: "a", operator: "equal", valueFrom: "" });
    rejects("when", { fact: "a", operator: "equal", valueFrom: "b..c" });
    rejects("when", { fact: "a", operator: "equal", valueFrom: "b", value: 1 });
  });
});

describe("ignoreCase", () => {
  test.each<[Condition, Facts]>([
    [{ fact: "a", operator: "containsWord", value: "down", ignoreCase: true }, { a: "Is DOWN" }],
    [{ fact: "a", operator: "equal", value: "Double", ignoreCase: true }, { a: "dOUBLE" }],
    [{ fact: "a", operator: "in", value: ["X", "Y"], ignoreCase: true }, { a: "y" }],
    [{ fact: "a", operator: "contains", value: "vip", ignoreCase: true }, { a: ["VIP"] }],
    [
      { fact: "a", operator: "startsWith", valueFrom: "b", ignoreCase: true },
      { a: "Ab", b: "aB" },
    ],
  ])("%j matches %j", (condition, facts) => {
    expect(holds(condition, facts)).toBe(true);
    expect(holds({ ...condition, ignoreCase: false }, facts)).toBe(false);
  });

  test("must be a boolean", () => {
    rejects("when", { fact: "a", operator: "equal", value: "b", ignoreCase: "yes" });
  });
});

describe("negated operators", () => {
  test.each([
    ["notEqual", "equal", "PE"],
    ["notIn", "in", ["PE"]],
    ["notContains", "contains", "PE"],
  ])("%s is the opposite of %s, also for missing values", (negated, operator, value) => {
    for (const facts of [{}, { a: null }, { a: "PE" }, { a: "US" }, { a: 1 }]) {
      const positive = holds({ fact: "a", operator, value }, facts);
      expect(holds({ fact: "a", operator: negated, value }, facts)).toBe(!positive);
    }
  });

  // `notIn` with a text would match every fact.
  test("in and notIn need a list", () => {
    rejects("when", { fact: "a", operator: "in", value: "PE" });
    rejects("when", { fact: "a", operator: "notIn", value: "PE" });
  });
});

describe("group", () => {
  const engine = createEngine({
    rules: [rule("low", 1, "g"), rule("high", 3, "g"), rule("free", 2), rule("other", 0, "h")],
  });
  const idsOf = (facts: Facts): readonly string[] => {
    const { outcomes } = engine.evaluate(facts);

    expect(engine.explain(facts).outcomes).toEqual(outcomes);
    return outcomes.map(({ ruleId }) => ruleId);
  };

  test("keeps the first match of each group and every rule without one", () => {
    expect(idsOf({})).toEqual(["high", "free", "other"]);
    expect(idsOf({ match: { high: false } })).toEqual(["free", "low", "other"]);
    // One evaluation does not affect the next.
    expect(idsOf({})).toEqual(["high", "free", "other"]);
  });

  test("does not explain the rules that it skips", () => {
    const { explanation } = engine.explain({});

    expect(explanation.map(({ ruleId }) => ruleId)).toEqual(["high", "free", "other"]);
  });

  test("must be a name", () => {
    rejects("group", "");
    rejects("group", 1);
  });
});

describe("retrying a run", () => {
  test("continues with the action that failed, as many times as needed", async () => {
    const log: string[] = [];
    const down = new Set(["b", "c"]);
    const act: Action = ({ ruleId }) => {
      if (down.has(ruleId)) {
        throw new RangeError("down");
      }
      log.push(ruleId);
    };
    const engine = createEngine({
      rules: ["a", "b", "c"].map((id) => ({ id, when: { all: [] }, then: { type: "act" } })),
      actions: { act },
    });
    const attempt = (skipRuleIds: readonly string[]) =>
      engine.run({}, { skipRuleIds }).then(
        () => undefined,
        (error: ActionFailedError) => error,
      );

    const first = await attempt([]);
    expect(first).toBeInstanceOf(ActionFailedError);
    expect(first?.completedRuleIds).toEqual(["a"]);

    down.delete("b");
    const second = await attempt(first?.completedRuleIds ?? []);
    expect(second?.completedRuleIds).toEqual(["a", "b"]);

    down.delete("c");
    const skipRuleIds = second?.completedRuleIds ?? [];
    expect((await engine.run({}, { skipRuleIds })).outcomes).toHaveLength(3);
    expect(log).toEqual(["a", "b", "c"]);
  });
});
