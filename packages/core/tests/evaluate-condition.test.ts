import { describe, expect, test } from "bun:test";

import { InvalidFactPathError, UnknownOperatorError } from "@rulix/core";
import type { Condition, Facts } from "@rulix/core";

import { evaluateCondition } from "../src/evaluate-condition";

const facts: Facts = { cart: { total: 120, coupon: "SAVE10" }, customer: { vip: false } };

const holds: Condition = { fact: "cart.total", operator: "greaterThan", value: 100 };
const fails: Condition = { fact: "customer.vip", operator: "equal", value: true };
const broken: Condition = { fact: "cart.total", operator: "unknown", value: 1 };

describe("evaluateCondition", () => {
  test("evaluates a single comparison", () => {
    expect(evaluateCondition(holds, facts)).toBe(true);
    expect(evaluateCondition(fails, facts)).toBe(false);
  });

  test.each<[Condition, boolean]>([
    [{ all: [holds, holds] }, true],
    [{ all: [holds, fails] }, false],
    [{ any: [fails, holds] }, true],
    [{ any: [fails, fails] }, false],
    [{ not: fails }, true],
    [{ not: holds }, false],
    [{ all: [] }, true],
    [{ any: [] }, false],
    [{ not: { all: [] } }, false],
    [{ not: { any: [] } }, true],
  ])("evaluates %j as %p", (condition, expected) => {
    expect(evaluateCondition(condition, facts)).toBe(expected);
  });

  test("evaluates groups nested in each other", () => {
    const condition: Condition = {
      all: [holds, { any: [fails, { not: { all: [holds, { not: { any: [holds] } }] } }] }],
    };

    expect(evaluateCondition(condition, facts)).toBe(true);
    expect(evaluateCondition({ not: condition }, facts)).toBe(false);
  });

  test("stops as soon as the result of a group is known", () => {
    expect(evaluateCondition({ all: [fails, broken] }, facts)).toBe(false);
    expect(evaluateCondition({ any: [holds, broken] }, facts)).toBe(true);
  });

  test("raises the failures of a comparison from inside a group", () => {
    expect(() => evaluateCondition({ not: { all: [holds, broken] } }, facts)).toThrow(
      UnknownOperatorError,
    );
    expect(() =>
      evaluateCondition({ any: [{ fact: "cart..total", operator: "equal", value: 1 }] }, facts),
    ).toThrow(InvalidFactPathError);
  });
});
