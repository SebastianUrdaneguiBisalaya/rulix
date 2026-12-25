import { describe, expect, test } from "bun:test";

import {
  InvalidFactPathError,
  InvalidRuleError,
  RulixError,
  UnknownOperatorError,
} from "@rulix/core";
import type { Condition, Facts, Rule } from "@rulix/core";

import { compileRules as compile } from "../src/compile-rules";
import { createOperatorLookup } from "../src/operators";

const compileRules = (rules: readonly Rule[]) => compile(rules, createOperatorLookup());

const facts: Facts = { cart: { total: 120, coupon: "SAVE10" }, customer: { vip: false } };

const holds: Condition = { fact: "cart.total", operator: "greaterThan", value: 100 };
const fails: Condition = { fact: "customer.vip", operator: "equal", value: true };
const broken: Condition = { fact: "cart.total", operator: "unknown", value: 1 };

const ruleWith = (when: Condition): Rule => ({ id: "rule", when, then: { type: "discount" } });

const matches = (condition: Condition): boolean | undefined =>
  compileRules([ruleWith(condition)])[0]?.matches(facts);

type Malformed = string | number | null | object;

// `Reflect.set` builds the malformed data that can arrive from JSON but that the types forbid.
const corrupt = <Target extends object>(target: Target, key: string, value: Malformed): Target => {
  Reflect.set(target, key, value);
  return target;
};

const errorOf = (rules: readonly Rule[]): InvalidRuleError | undefined => {
  try {
    compileRules(rules);
  } catch (error) {
    if (error instanceof InvalidRuleError) {
      return error;
    }
  }
  return undefined;
};

describe("compileRules", () => {
  test.each<[Condition, boolean]>([
    [holds, true],
    [fails, false],
    [{ all: [holds, holds] }, true],
    [{ all: [holds, fails] }, false],
    [{ any: [fails, holds] }, true],
    [{ any: [fails, fails] }, false],
    [{ not: fails }, true],
    [{ not: holds }, false],
    [{ all: [] }, true],
    [{ any: [] }, false],
    [{ all: [holds, { any: [fails, { not: { all: [holds, fails] } }] }] }, true],
  ])("evaluates %j as %p", (condition, expected) => {
    expect(matches(condition)).toBe(expected);
  });

  test("stops evaluating a group as soon as its result is known", () => {
    let reads = 0;
    const counted = {
      get total(): number {
        reads += 1;
        return 120;
      },
    };
    const read: Condition = { fact: "counted.total", operator: "equal", value: 120 };

    compileRules([ruleWith({ all: [fails, read] })])[0]?.matches({ ...facts, counted });
    compileRules([ruleWith({ any: [holds, read] })])[0]?.matches({ ...facts, counted });

    expect(reads).toBe(0);
  });

  test("resolves paths and operators once, when compiling", () => {
    const comparison = { fact: "cart.total", operator: "equal", value: 120 };
    const [compiled] = compileRules([ruleWith(comparison)]);

    comparison.fact = "cart..total";
    comparison.operator = "unknown";

    expect(compiled?.matches(facts)).toBe(true);
    expect(compiled?.matches({ cart: { total: 1 } })).toBe(false);
  });

  test("keeps the order, defaults the priority and adds the rule to its outcome", () => {
    const rules: Rule[] = [
      ruleWith(holds),
      { id: "second", priority: 5, when: fails, then: { type: "block", params: { days: 2 } } },
    ];
    const copy = structuredClone(rules);

    const compiled = compileRules(rules);

    expect(compiled.map(({ priority }) => priority)).toEqual([0, 5]);
    expect(compiled.map(({ outcome }) => outcome)).toEqual([
      { ruleId: "rule", type: "discount" },
      { ruleId: "second", type: "block", params: { days: 2 } },
    ]);
    expect(rules).toEqual(copy);
  });

  test("identifies the rule and keeps the cause of an unknown operator or a bad path", () => {
    const operator = errorOf([ruleWith({ any: [holds, broken] })]);
    const path = errorOf([
      ruleWith({ not: { fact: "cart.__proto__", operator: "equal", value: 1 } }),
    ]);

    expect(operator).toBeInstanceOf(RulixError);
    expect(operator?.ruleId).toBe("rule");
    expect(operator?.cause).toBeInstanceOf(UnknownOperatorError);
    expect(path?.cause).toBeInstanceOf(InvalidFactPathError);
  });

  test.each<[string, Malformed]>([
    ["when", null],
    ["when", {}],
    ["when", []],
    ["when", { all: {} }],
    ["when", { any: "no" }],
    ["when", { all: [], any: [] }],
    ["when", { not: null }],
    ["when", { fact: 1, operator: "equal", value: 1 }],
    ["when", { fact: "a", value: 1 }],
    ["when", { fact: "a", operator: "equal" }],
    ["then", null],
    ["then", {}],
    ["priority", Number.NaN],
    ["priority", "1"],
  ])("rejects a rule whose %s is %j", (key, value) => {
    expect(errorOf([corrupt(ruleWith(holds), key, value)])?.ruleId).toBe("rule");
  });

  test("identifies a rule without a usable id by its position", () => {
    const nameless = corrupt(ruleWith(holds), "id", "");

    expect(errorOf([ruleWith(holds), nameless])?.ruleId).toBe("#1");
    expect(errorOf(corrupt<Rule[]>([], "0", null))?.ruleId).toBe("#0");
  });

  test("rejects repeated identifiers", () => {
    expect(errorOf([ruleWith(holds), ruleWith(fails)])?.ruleId).toBe("rule");
  });
});
