import { describe, expect, expectTypeOf, test } from "bun:test";

import { createEngine } from "@rulix/core";
import type { JsonValue, Rule } from "@rulix/core";
import { parseRules, RulesValidationError, RulixError } from "@rulix/validation";
import type { ValidationIssue } from "@rulix/validation";

import corePackage from "../../core/package.json";

const comparison = { fact: "cart.total", operator: "greaterThan", value: 100 };
const then = { type: "discount" };
const rule = { id: "a", when: comparison, then };

const issuesOf = (input: JsonValue): readonly ValidationIssue[] => {
  try {
    parseRules(input);
  } catch (error) {
    if (error instanceof RulesValidationError) {
      return error.issues;
    }
  }
  return [];
};

const pathsOf = (input: JsonValue): readonly string[] =>
  issuesOf(input).map(({ path }) => path.join("."));

describe("parseRules", () => {
  const rules = [
    {
      id: "nested",
      priority: -1.5,
      when: { all: [{ any: [comparison, { not: { all: [] } }] }] },
      then: { type: "approve", params: { tags: ["a", null], limits: { days: 2 } } },
    },
    rule,
    {
      id: "expressive",
      group: "offers",
      when: {
        some: "cart.lines",
        where: { fact: "price", operator: "lessThan", valueFrom: "list", ignoreCase: true },
      },
      then,
    },
  ];

  test("returns valid rules, typed for the engine and unchanged", () => {
    const copy = structuredClone(rules);
    const parsed = parseRules(rules);

    expect(parsed).toEqual(copy);
    expect(rules).toEqual(copy);
    expectTypeOf(parsed).toEqualTypeOf<readonly Rule[]>();
    expect(
      createEngine({ rules: parsed }).evaluate({ cart: { total: 120 } }).outcomes,
    ).toHaveLength(2);
  });

  test("accepts an empty list", () => {
    expect(parseRules([])).toEqual([]);
  });

  test.each<JsonValue>([null, "rules", 1, {}, rule])("rejects %j instead of a list", (input) => {
    expect(() => parseRules(input)).toThrow(RulesValidationError);
    expect(() => parseRules(input)).toThrow(RulixError);
  });

  test.each<[JsonValue, string]>([
    [null, "0"],
    [{ ...rule, id: "" }, "0.id"],
    [{ when: comparison, then }, "0.id"],
    [{ ...rule, priority: "1" }, "0.priority"],
    [{ ...rule, priorty: 1 }, "0"],
    [{ ...rule, then: null }, "0.then"],
    [{ ...rule, then: { type: "" } }, "0.then.type"],
    [{ ...rule, then: { type: "x", params: [] } }, "0.then.params"],
    [{ id: "a", then }, "0.when"],
    [{ ...rule, when: null }, "0.when"],
    [{ ...rule, when: [] }, "0.when"],
    [{ ...rule, when: {} }, "0.when"],
    [{ ...rule, when: { all: [], any: [] } }, "0.when"],
    [{ ...rule, when: { all: {} } }, "0.when.all"],
    [{ ...rule, when: { ...comparison, extra: 1 } }, "0.when"],
    [{ ...rule, when: { fact: "a", operator: "equal" } }, "0.when.value"],
    [{ ...rule, when: { ...comparison, fact: 1 } }, "0.when.fact"],
    [{ ...rule, when: { ...comparison, valueFrom: "a" } }, "0.when"],
    [{ ...rule, when: { fact: "a", operator: "equal", valueFrom: 1 } }, "0.when.valueFrom"],
    [{ ...rule, when: { ...comparison, ignoreCase: "yes" } }, "0.when.ignoreCase"],
    [{ ...rule, when: { some: "a" } }, "0.when.where"],
    [{ ...rule, when: { some: "a", where: { not: {} } } }, "0.when.where.not"],
    [{ ...rule, group: "" }, "0.group"],
    [{ ...rule, when: { every: "a" } }, "0.when.where"],
    [{ ...rule, when: { every: "", where: { all: [] } } }, "0.when.every"],
    [{ ...rule, when: { any: [comparison, { not: { fact: "a" } }] } }, "0.when.any.1.not.operator"],
  ])("rejects the rule %j at %s", (invalid, path) => {
    expect(pathsOf([invalid])).toContain(path);
  });

  test("reports every problem of every rule", () => {
    const input = [{ ...rule, id: "" }, rule, { ...rule, when: { all: [{}, { any: 1 }] } }];

    expect(pathsOf(input)).toEqual(["0.id", "2.when.all.0", "2.when.all.1.any", "2.id"]);
  });

  test("rejects repeated identifiers", () => {
    expect(issuesOf([rule, rule])).toEqual([
      { path: [1, "id"], message: 'Another rule has the id "a"' },
    ]);
  });

  test("keeps Zod out of the core package", () => {
    expect(Object.keys(corePackage.dependencies)).toEqual(["@rulix/errors"]);
    expect(corePackage).not.toHaveProperty("peerDependencies");
  });
});
