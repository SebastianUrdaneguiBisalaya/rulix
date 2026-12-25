import { describe, expect, test } from "bun:test";

import { RulixError, UnknownOperatorError } from "@rulix/core";
import type { BuiltInOperator, FactValue, JsonValue } from "@rulix/core";

import { createOperatorLookup } from "../src/operators";

const getOperator = createOperatorLookup();

type Case = [BuiltInOperator, FactValue, JsonValue];

const matching: Case[] = [
  ["equal", 1, 1],
  ["equal", null, null],
  ["equal", [1, [2]], [1, [2]]],
  ["equal", { a: 1, b: { c: 2 }, d: undefined }, { b: { c: 2 }, a: 1 }],
  ["notEqual", 1, "1"],
  ["notEqual", null, 0],
  ["greaterThan", 2, 1],
  ["greaterThan", "2026-02-01", "2026-01-31"],
  ["greaterThanOrEqual", 1, 1],
  ["lessThan", 1, 2],
  ["lessThanOrEqual", "a", "a"],
  ["in", "high", ["critical", "high"]],
  ["in", { code: "PE" }, [{ code: "PE" }]],
  ["notIn", "low", ["critical", "high"]],
  ["notIn", "low", []],
  ["contains", ["a", "b"], "b"],
  ["contains", [{ sku: "A-1" }], { sku: "A-1" }],
  ["contains", "invoice 42", "voice"],
  ["notContains", ["a"], "b"],
  ["notContains", "invoice", "order"],
  ["startsWith", "PE-LIM", "PE-"],
  ["endsWith", "report.pdf", ".pdf"],
];

const notMatching: Case[] = [
  ["equal", 1, "1"],
  ["equal", 0, false],
  ["equal", null, 0],
  ["equal", [1, 2], [2, 1]],
  ["equal", [1], { "0": 1 }],
  ["equal", { "0": 1 }, [1]],
  ["equal", { a: 1 }, { a: 1, b: 2 }],
  ["equal", { a: 1 }, { b: 1 }],
  ["equal", Number.NaN, 0],
  ["notEqual", [1], [1]],
  ["greaterThan", 1, 1],
  ["greaterThan", "10", 9],
  ["greaterThan", Number.NaN, 0],
  ["greaterThanOrEqual", null, 0],
  ["lessThan", null, 1],
  ["lessThan", true, 2],
  ["lessThanOrEqual", [1], 1],
  ["in", "a", "abc"],
  ["in", "PE", [["PE"]]],
  ["notIn", "a", "abc"],
  ["notIn", "a", ["a"]],
  ["contains", "a1", 1],
  ["contains", 12, 1],
  ["contains", { a: 1 }, "a"],
  ["contains", "Invoice", "invoice"],
  ["notContains", "a1", 1],
  ["notContains", 12, 1],
  ["notContains", ["a"], "a"],
  ["startsWith", ["PE-LIM"], "PE-"],
  ["startsWith", "PE-LIM", 1],
  ["endsWith", null, "null"],
];

describe("built-in operators", () => {
  test.each(matching)("%s matches %p with %p", (name, actual, expected) => {
    expect(getOperator(name)(actual, expected)).toBe(true);
  });

  test.each(notMatching)("%s does not match %p with %p", (name, actual, expected) => {
    expect(getOperator(name)(actual, expected)).toBe(false);
  });

  const names: Record<BuiltInOperator, JsonValue> = {
    equal: null,
    notEqual: 1,
    greaterThan: 1,
    greaterThanOrEqual: 1,
    lessThan: 1,
    lessThanOrEqual: 1,
    in: [null],
    notIn: [1],
    contains: "a",
    notContains: "a",
    startsWith: "a",
    endsWith: "a",
  };

  test.each(Object.entries(names))("%s never matches a missing value", (name, expected) => {
    expect(getOperator(name)(undefined, expected)).toBe(false);
  });

  test.each(["between", "toString", "__proto__", ""])("rejects the unknown operator %p", (name) => {
    expect(() => getOperator(name)).toThrow(UnknownOperatorError);
    expect(() => getOperator(name)).toThrow(RulixError);
  });
});
