import { describe, expect, expectTypeOf, test } from "bun:test";
import { z } from "zod";

import { createEngine } from "@rulix/core";
import type { FactValue } from "@rulix/core";
import { FactsValidationError, parseFacts, RulixError } from "@rulix/validation";
import type { ValidationIssue } from "@rulix/validation";

const schema = z.object({
  cart: z.object({
    total: z.coerce.number(),
    coupon: z.string().optional(),
    items: z.array(z.object({ sku: z.string() })),
  }),
  channel: z.string().default("web"),
});

const issuesOf = (input: FactValue): readonly ValidationIssue[] => {
  try {
    parseFacts(schema, input);
  } catch (error) {
    if (error instanceof FactsValidationError) {
      return error.issues;
    }
  }
  return [];
};

describe("parseFacts", () => {
  test("returns what the schema produces, with its inferred type", () => {
    const input = { cart: { total: "120", items: [{ sku: "A-1" }] }, extra: true };
    const copy = structuredClone(input);

    const facts = parseFacts(schema, input);

    expect(facts).toStrictEqual({
      cart: { total: 120, items: [{ sku: "A-1" }] },
      channel: "web",
    });
    expect(input).toEqual(copy);
    expectTypeOf(facts).toEqualTypeOf<z.output<typeof schema>>();
    expectTypeOf(facts.cart.total).toEqualTypeOf<number>();
  });

  test("returns facts that an engine can evaluate", () => {
    const engine = createEngine({
      rules: [
        {
          id: "web",
          when: { fact: "channel", operator: "equal", value: "web" },
          then: { type: "discount" },
        },
      ],
    });

    const facts = parseFacts(schema, { cart: { total: 1, items: [] } });

    expect(engine.evaluate(facts).outcomes).toHaveLength(1);
  });

  test("reports every problem with its path", () => {
    const input = { cart: { total: "many", coupon: 1, items: [{ sku: "A-1" }, {}] } };

    expect(issuesOf(input).map(({ path }) => path)).toEqual([
      ["cart", "total"],
      ["cart", "coupon"],
      ["cart", "items", 1, "sku"],
    ]);
  });

  test.each<[FactValue]>([[null], ["facts"], [[]]])("rejects %p as a whole", (input) => {
    expect(issuesOf(input).map(({ path }) => path)).toEqual([[]]);
    expect(() => parseFacts(schema, input)).toThrow(FactsValidationError);
    expect(() => parseFacts(schema, input)).toThrow(RulixError);
  });

  test("rejects missing facts", () => {
    expect(() => parseFacts(schema, undefined)).toThrow(FactsValidationError);
  });

  test("only accepts schemas that produce values that rules can read", () => {
    const parse = parseFacts<{ readonly at: string }>;

    expectTypeOf(z.object({ at: z.string() })).toExtend<Parameters<typeof parse>[0]>();
    expectTypeOf(z.object({ at: z.date() })).not.toExtend<Parameters<typeof parse>[0]>();
  });
});
