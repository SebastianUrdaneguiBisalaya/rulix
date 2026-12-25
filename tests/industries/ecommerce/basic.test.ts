/**
 * Online store, basic: the shipping options of an order.
 *
 * Problem: the delivery options offered before payment depend on the destination and the basket, and
 * the logistics team changes them when a carrier changes its terms.
 *
 * Rules:
 * - Standard shipping is offered to Peru and Chile.
 * - Express shipping is offered to Lima for orders that weigh 5 kg or less.
 * - Shipping is free for orders of 150.00 or more sent to Peru.
 *
 * Expected result: each order gets exactly the options it qualifies for, and an order to a country
 * without delivery gets none.
 */
import { describe, expect, test } from "bun:test";

import { createEngine } from "@rulix/core";
import type { Facts } from "@rulix/core";

import { reportDuration } from "../duration";

const engine = createEngine({
  rules: [
    {
      id: "standard",
      when: { fact: "destination.country", operator: "in", value: ["PE", "CL"] },
      then: { type: "offer", params: { days: 5 } },
    },
    {
      id: "express",
      when: {
        all: [
          { fact: "destination.city", operator: "equal", value: "Lima" },
          { fact: "weightGrams", operator: "lessThanOrEqual", value: 5000 },
        ],
      },
      then: { type: "offer", params: { days: 1 } },
    },
    {
      id: "free",
      when: {
        all: [
          { fact: "destination.country", operator: "equal", value: "PE" },
          { fact: "totalCents", operator: "greaterThanOrEqual", value: 15_000 },
        ],
      },
      then: { type: "free-shipping" },
    },
  ],
});

const order = (country: string, city: string, weightGrams: number, totalCents: number): Facts => ({
  destination: { country, city },
  weightGrams,
  totalCents,
});

describe("online store, basic", () => {
  test.each<[string, Facts, readonly string[]]>([
    ["a light order to Lima", order("PE", "Lima", 800, 4000), ["standard", "express"]],
    ["a heavy order to Lima", order("PE", "Lima", 5001, 4000), ["standard"]],
    ["a large order to Cusco", order("PE", "Cusco", 800, 15_000), ["standard", "free"]],
    ["a large order to Chile", order("CL", "Santiago", 800, 90_000), ["standard"]],
    ["an order to a country without delivery", order("BR", "Lima City", 800, 90_000), []],
  ])("offers the options of %s", (_, facts, expected) => {
    expect(engine.evaluate(facts).outcomes.map(({ ruleId }) => ruleId)).toEqual([...expected]);
  });

  test("reports how long it takes to offer the options", async () => {
    await reportDuration("ecommerce/basic: one order", () => {
      engine.evaluate(order("PE", "Lima", 800, 15_000));
    });
  });
});
