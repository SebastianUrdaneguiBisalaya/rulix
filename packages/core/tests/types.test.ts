import { describe, expect, expectTypeOf, test } from "bun:test";

import type { Condition, EvaluationResult, Facts, JsonValue, Rule } from "@rulix/core";

// `expectTypeOf` is checked by `bun run typecheck`, not when the tests run.

describe("Rule", () => {
  test("survives a JSON round trip with nested conditions", () => {
    const rule: Rule = {
      id: "eligible-household",
      priority: 10,
      when: {
        all: [
          { fact: "applicant.region", operator: "in", value: ["PE-LIM", "PE-CAL"] },
          {
            any: [
              { fact: "household.income", operator: "lessThan", value: 1500 },
              { not: { fact: "household.hasHome", operator: "equal", value: true } },
            ],
          },
        ],
      },
      then: { type: "approve", params: { program: "housing", tags: ["social", null] } },
    };

    expect(JSON.parse(JSON.stringify(rule))).toEqual(rule);
  });

  test("requires an id, a condition and an outcome", () => {
    expectTypeOf<{ id: string; when: Condition; then: { type: string } }>().toExtend<Rule>();
    expectTypeOf<{ when: Condition; then: { type: string } }>().not.toExtend<Rule>();
    expectTypeOf<{ id: string; then: { type: string } }>().not.toExtend<Rule>();
    expectTypeOf<{ id: string; when: Condition }>().not.toExtend<Rule>();
  });
});

describe("JsonValue", () => {
  test("rejects values that JSON cannot represent", () => {
    expectTypeOf<{ list: (string | null)[] }>().toExtend<JsonValue>();
    expectTypeOf<undefined>().not.toExtend<JsonValue>();
    expectTypeOf<bigint>().not.toExtend<JsonValue>();
    expectTypeOf<Date>().not.toExtend<JsonValue>();
    expectTypeOf<() => string>().not.toExtend<JsonValue>();
  });
});

describe("Condition", () => {
  test("rejects incomplete comparisons and groups that are not lists", () => {
    expectTypeOf<{ fact: string; operator: string }>().not.toExtend<Condition>();
    expectTypeOf<{ all: Condition }>().not.toExtend<Condition>();
    expectTypeOf<{ not: Condition[] }>().not.toExtend<Condition>();
  });
});

describe("Facts", () => {
  test("accepts optional values but not functions or dates", () => {
    expectTypeOf<{ cart: { total: number; coupon?: string } }>().toExtend<Facts>();
    expectTypeOf<{ createdAt: Date }>().not.toExtend<Facts>();
    expectTypeOf<{ total: () => number }>().not.toExtend<Facts>();
  });
});

describe("EvaluationResult", () => {
  test("links each outcome to its rule", () => {
    expectTypeOf<EvaluationResult["outcomes"][number]>().toHaveProperty("ruleId");
    expectTypeOf<EvaluationResult>().toExtend<{
      readonly outcomes: readonly { readonly ruleId: string; readonly type: string }[];
    }>();
  });
});
