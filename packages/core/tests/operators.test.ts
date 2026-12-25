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
  ["notContains", "a1", 1],
  ["notContains", 12, 1],
  ["exists", 0, true],
  ["exists", null, false],
  ["containsWord", "down", "down"],
  ["containsWord", "download is (down)!", "down"],
  ["containsWord", "we lost data today", "lost data"],
  ["containsWord", "se cayó, ¿ayuda?", "cayó"],
  ["containsWord", "uses C++ and Go", "C++"],
  ["dateBefore", "2026-06-30", "2026-07-01"],
  ["dateOnOrBefore", "2026-07-01", "2026-07-01"],
  ["dateAfter", "2027-01-01", "2026-12-31"],
  ["dateOnOrAfter", "2026-07-01", "2026-07-01"],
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
  ["notIn", "a", ["a"]],
  ["contains", "a1", 1],
  ["contains", 12, 1],
  ["contains", { a: 1 }, "a"],
  ["contains", "Invoice", "invoice"],
  ["notContains", ["a"], "a"],
  ["containsWord", "download, shutdown, down_time, down2", "down"],
  ["containsWord", "Down", "down"],
  ["containsWord", "ñandú", "and"],
  ["containsWord", "\u{20000}down\u{20000}", "down"],
  ["containsWord", "a b", ""],
  ["containsWord", ["down"], "down"],
  ["containsWord", "1", 1],
  ["dateBefore", "2026-07-01", "2026-07-01"],
  ["dateAfter", "2026-07-01", "2026-07-01"],
  ["startsWith", ["PE-LIM"], "PE-"],
  ["startsWith", "PE-LIM", 1],
  ["endsWith", null, "null"],
  ["exists", null, true],
  ["exists", "a", false],
  ["exists", "a", "true"],
];

describe("built-in operators", () => {
  test.each(matching)("%s matches %p with %p", (name, actual, expected) => {
    expect(getOperator(name)(actual, expected)).toBe(true);
  });

  test.each(notMatching)("%s does not match %p with %p", (name, actual, expected) => {
    expect(getOperator(name)(actual, expected)).toBe(false);
  });

  const missing: Record<BuiltInOperator, [JsonValue, boolean]> = {
    exists: [true, false],
    equal: [null, false],
    greaterThan: [1, false],
    greaterThanOrEqual: [1, false],
    lessThan: [1, false],
    lessThanOrEqual: [1, false],
    in: [[null], false],
    dateBefore: ["2026-01-01", false],
    dateOnOrBefore: ["2026-01-01", false],
    dateAfter: ["2026-01-01", false],
    dateOnOrAfter: ["2026-01-01", false],
    contains: ["a", false],
    containsWord: ["a", false],
    startsWith: ["a", false],
    endsWith: ["a", false],
    notEqual: [null, true],
    notIn: [[null], true],
    notContains: ["a", true],
  };

  test.each(Object.entries(missing))(
    "%s defines what a missing value does",
    (name, [expected, holds]) => {
      expect(getOperator(name)(undefined, expected)).toBe(holds);
    },
  );

  test.each(["between", "toString", "__proto__", ""])("rejects the unknown operator %p", (name) => {
    expect(() => getOperator(name)).toThrow(UnknownOperatorError);
    expect(() => getOperator(name)).toThrow(RulixError);
  });
});
