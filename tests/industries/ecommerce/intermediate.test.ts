/**
 * Online store, intermediate: fraud screening before charging a card.
 *
 * Problem: each order must be blocked, sent to manual review or approved, and the support team has
 * to tell why. Data from the payment provider is sometimes incomplete.
 *
 * Rules, from the highest priority to the lowest. Only the first that applies counts.
 * - Block an order with five or more failed payments in the last hour.
 * - Review an order whose card was not issued in a country where the store sells. An unknown card
 *   country is reviewed too.
 * - Review an order of 1,000.00 or more from an account younger than 7 days.
 * - Approve every other order.
 *
 * Expected result: one decision per order, with the rule that made it, and no approval for an order
 * with missing card data.
 */
import { describe, expect, test } from "bun:test";

import { createEngine } from "@rulix/core";
import type { Facts, Rule } from "@rulix/core";

import { reportDuration } from "../duration";

const rules: readonly Rule[] = [
  {
    id: "card-testing",
    priority: 30,
    when: { fact: "payment.failedLastHour", operator: "greaterThanOrEqual", value: 5 },
    then: { type: "block" },
  },
  {
    id: "foreign-card",
    priority: 20,
    // It also holds when the country is missing, so an unknown card is not approved.
    when: { fact: "card.country", operator: "notIn", value: ["PE", "CL", "CO"] },
    then: { type: "review" },
  },
  {
    id: "new-account",
    priority: 10,
    when: {
      all: [
        { fact: "totalCents", operator: "greaterThanOrEqual", value: 100_000 },
        { fact: "account.ageDays", operator: "lessThan", value: 7 },
      ],
    },
    then: { type: "review" },
  },
  { id: "approve", when: { all: [] }, then: { type: "approve" } },
];

const screening = createEngine({ strategy: "first", rules });

type Order = {
  readonly failed?: number;
  readonly country?: string | null;
  readonly totalCents?: number;
  readonly ageDays?: number;
};

const factsOf = ({
  failed = 0,
  country = "PE",
  totalCents = 5000,
  ageDays = 400,
}: Order): Facts => ({
  payment: { failedLastHour: failed },
  card: country === null ? {} : { country },
  totalCents,
  account: { ageDays },
});

const decide = (facts: Facts): string | undefined => screening.evaluate(facts).outcomes[0]?.ruleId;

describe("online store, intermediate", () => {
  test.each<[string, Order, string]>([
    ["an ordinary order", {}, "approve"],
    ["repeated failed payments", { failed: 5, country: "US" }, "card-testing"],
    ["a foreign card", { country: "US" }, "foreign-card"],
    ["an unknown card country", { country: null }, "foreign-card"],
    ["a large order of a new account", { totalCents: 100_000, ageDays: 6 }, "new-account"],
    ["a large order of an old account", { totalCents: 100_000, ageDays: 7 }, "approve"],
  ])("decides on %s", (_, order, expected) => {
    expect(decide(factsOf(order))).toBe(expected);
  });

  test("tells support why an order was reviewed", () => {
    const { explanation } = screening.explain(factsOf({ country: "US" }));

    expect(explanation.at(-1)).toMatchObject({
      ruleId: "foreign-card",
      matched: true,
      condition: { actual: "US", result: true },
    });
  });

  test("reports how long it takes to screen an order", async () => {
    await reportDuration("ecommerce/intermediate: screen one order", () => {
      screening.evaluate(factsOf({ totalCents: 100_000 }));
    });
  });
});
