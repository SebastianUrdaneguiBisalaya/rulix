import { describe, expect, test } from "bun:test";

import { createEngine } from "@rulix/core";
import type { Condition, ConditionExplanation, Facts, Rule, Strategy } from "@rulix/core";

const holds: Condition = { fact: "cart.total", operator: "greaterThan", value: 100 };
const fails: Condition = { fact: "cart.coupon", operator: "equal", value: "SAVE" };

const rule = (id: string, when: Condition, priority = 0): Rule => ({
  id,
  priority,
  when,
  then: { type: "discount" },
});

const facts: Facts = { cart: { total: 120 } };
const held = { ...holds, result: true, actual: 120 };
const failed = { ...fails, result: false };

const explain = (when: Condition, input: Facts = facts) =>
  createEngine({ rules: [rule("a", when)] }).explain(input).explanation[0];

describe("engine.explain", () => {
  test("shows the compared values, without an actual value when it is missing", () => {
    expect(explain(holds)).toStrictEqual({ ruleId: "a", matched: true, condition: held });
    expect(explain(fails)).toStrictEqual({ ruleId: "a", matched: false, condition: failed });
  });

  test.each<[Condition, ConditionExplanation]>([
    [{ all: [holds, fails, holds] }, { result: false, all: [held, failed] }],
    [{ all: [holds, holds] }, { result: true, all: [held, held] }],
    [{ any: [fails, holds, fails] }, { result: true, any: [failed, held] }],
    [{ any: [fails] }, { result: false, any: [failed] }],
    [{ all: [] }, { result: true, all: [] }],
    [{ any: [] }, { result: false, any: [] }],
    [{ not: { any: [fails] } }, { result: true, not: { result: false, any: [failed] } }],
  ])("explains %j with the conditions that were evaluated", (when, expected) => {
    expect(explain(when)?.condition).toStrictEqual(expected);
  });

  test.each<Strategy>(["all", "first"])(
    "returns the outcomes of evaluate with the %s strategy",
    (strategy) => {
      const engine = createEngine({
        rules: [rule("low", holds), rule("high", holds, 2), rule("no", fails, 3)],
        strategy,
      });

      const { outcomes, explanation } = engine.explain(facts);

      expect({ outcomes }).toEqual(engine.evaluate(facts));
      expect(explanation.map(({ ruleId }) => ruleId)).toEqual(
        strategy === "all" ? ["no", "high", "low"] : ["no", "high"],
      );
    },
  );

  test("can be serialized to JSON without losing anything", () => {
    const input: Facts = { order: { at: Number.NaN, tags: ["a", undefined], note: undefined } };
    const explanation = explain({ fact: "order", operator: "notEqual", value: null }, input);

    expect(explanation?.condition).toHaveProperty("actual", { at: null, tags: ["a", null] });
    expect(JSON.parse(JSON.stringify(explanation))).toStrictEqual(explanation);
  });

  test("does not share values with the facts or the rules", () => {
    const value = ["a"];
    const input = { tags: ["a"] };
    const condition = explain({ fact: "tags", operator: "equal", value }, input)?.condition;
    const comparison = condition !== undefined && "value" in condition ? condition : undefined;

    expect(comparison).toMatchObject({ actual: ["a"], value: ["a"] });
    expect(comparison?.actual).not.toBe(input.tags);
    expect(comparison?.value).not.toBe(value);
  });

  test("adds no reads of the facts to evaluate", () => {
    let reads = 0;
    const cart = {
      get total(): number {
        reads += 1;
        return 120;
      },
    };

    createEngine({ rules: [rule("a", holds)] }).evaluate({ cart });

    expect(reads).toBe(1);
  });

  test("raises the same errors as evaluate", () => {
    const engine = createEngine({
      rules: [rule("a", { fact: "a", operator: "fail", value: 1 })],
      operators: {
        fail: () => {
          throw new RangeError("operator");
        },
      },
    });

    expect(() => engine.explain(facts)).toThrow(RangeError);
  });
});
