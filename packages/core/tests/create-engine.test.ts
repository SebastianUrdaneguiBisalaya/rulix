import { describe, expect, test } from "bun:test";

import { createEngine, InvalidRuleError, InvalidStrategyError, RulixError } from "@rulix/core";
import type { EngineOptions, Facts, Rule, Strategy } from "@rulix/core";

const rule = (id: string, minimum: number, priority?: number): Rule => ({
  id,
  ...(priority === undefined ? {} : { priority }),
  when: { fact: "cart.total", operator: "greaterThanOrEqual", value: minimum },
  then: { type: "discount", params: { minimum } },
});

const facts: Facts = { cart: { total: 120 } };

const idsOf = (rules: readonly Rule[], strategy?: Strategy): readonly string[] =>
  createEngine(strategy === undefined ? { rules } : { rules, strategy })
    .evaluate(facts)
    .outcomes.map(({ ruleId }) => ruleId);

describe("createEngine", () => {
  const rules = [
    rule("default", 0),
    rule("negative", 0, -1),
    rule("high", 100, 10),
    rule("unmatched", 500, 99),
    rule("tie-first", 0, 5),
    rule("tie-second", 0, 5),
  ];

  test("returns every match by priority, and ties in the given order", () => {
    const expected = ["high", "tie-first", "tie-second", "default", "negative"];

    expect(idsOf(rules)).toEqual(expected);
    expect(idsOf(rules, "all")).toEqual(expected);
  });

  test("returns only the match with the highest priority with the first strategy", () => {
    expect(idsOf(rules, "first")).toEqual(["high"]);
  });

  test("does not evaluate the rules after the first match", () => {
    let reads = 0;
    const counted = {
      get total(): number {
        reads += 1;
        return 120;
      },
    };

    createEngine({ rules: [rule("a", 0), rule("b", 0)], strategy: "first" }).evaluate({
      cart: counted,
    });

    expect(reads).toBe(1);
  });

  test.each<Strategy>(["all", "first"])(
    "returns no outcomes when nothing matches with the %s strategy",
    (strategy) => {
      expect(createEngine({ rules: [rule("a", 500)], strategy }).evaluate(facts)).toEqual({
        outcomes: [],
      });
      expect(createEngine({ rules: [], strategy }).evaluate(facts)).toEqual({ outcomes: [] });
    },
  );

  test("does not chain rules", () => {
    const engine = createEngine({
      rules: [
        {
          id: "set-flag",
          when: { all: [] },
          then: { type: "set", params: { flag: true } },
        },
        {
          id: "read-flag",
          when: { fact: "flag", operator: "equal", value: true },
          then: rule("x", 0).then,
        },
      ],
    });

    expect(engine.evaluate(facts).outcomes.map(({ ruleId }) => ruleId)).toEqual(["set-flag"]);
  });

  test("does not mutate the rules or the facts", () => {
    const originalRules = [rule("low", 0, 1), rule("high", 0, 2)];
    const originalFacts: Facts = { cart: { total: 120 } };
    const copies = structuredClone({ originalRules, originalFacts });

    createEngine({ rules: originalRules }).evaluate(originalFacts);

    expect({ originalRules, originalFacts }).toEqual(copies);
  });

  test("is not affected by changes to the rule list or to a returned outcome", () => {
    const list = [rule("a", 0)];
    const engine = createEngine({ rules: list });

    list.push(rule("b", 0));
    Reflect.set(engine.evaluate(facts).outcomes[0] ?? {}, "ruleId", "changed");

    expect(engine.evaluate(facts).outcomes.map(({ ruleId }) => ruleId)).toEqual(["a"]);
  });

  test.each(["frist", "FIRST", "", "toString", null])("rejects the strategy %p", (strategy) => {
    const options: EngineOptions = { rules };
    // Untyped code can send what the types forbid.
    Reflect.set(options, "strategy", strategy);

    expect(() => createEngine(options)).toThrow(InvalidStrategyError);
    expect(() => createEngine(options)).toThrow(RulixError);
  });

  test("rejects invalid rules when the engine is created", () => {
    expect(() => createEngine({ rules: [rule("a", 0), rule("a", 0)] })).toThrow(InvalidRuleError);
  });
});
