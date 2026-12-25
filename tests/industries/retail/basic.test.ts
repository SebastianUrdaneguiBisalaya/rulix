/**
 * Retail, basic: discounts at the supermarket till.
 *
 * Problem: the marketing team changes the discounts every week, and each change should not need a
 * new version of the till software.
 *
 * Rules:
 * - 10% off a purchase of 100.00 or more.
 * - 5% off for loyalty members.
 * - Free delivery for a purchase of 80.00 or more that is delivered at home.
 *
 * Expected result: each purchase gets exactly the discounts it qualifies for. Money is written in
 * cents, so that totals are exact.
 */
import { describe, expect, test } from "bun:test";

import { createEngine } from "@rulix/core";
import type { Facts, Rule } from "@rulix/core";

import { reportDuration } from "../duration";

const rules: readonly Rule[] = [
  {
    id: "big-basket",
    when: { fact: "cart.totalCents", operator: "greaterThanOrEqual", value: 10_000 },
    then: { type: "discount", params: { percent: 10 } },
  },
  {
    id: "loyalty",
    when: { fact: "customer.member", operator: "equal", value: true },
    then: { type: "discount", params: { percent: 5 } },
  },
  {
    id: "free-delivery",
    when: {
      all: [
        { fact: "cart.totalCents", operator: "greaterThanOrEqual", value: 8000 },
        { fact: "cart.delivery", operator: "equal", value: "home" },
      ],
    },
    then: { type: "free-delivery" },
  },
];

const engine = createEngine({ rules });

const purchase = (totalCents: number, delivery: string, member?: boolean): Facts => ({
  cart: { totalCents, delivery },
  // A customer without a loyalty card has no `member` fact at all.
  customer: member === undefined ? {} : { member },
});

const applied = (facts: Facts): readonly string[] =>
  engine.evaluate(facts).outcomes.map(({ ruleId }) => ruleId);

describe("retail, basic", () => {
  test.each<[string, Facts, readonly string[]]>([
    ["a small purchase", purchase(2500, "store"), []],
    ["exactly 100.00", purchase(10_000, "store"), ["big-basket"]],
    ["one cent short of 100.00", purchase(9999, "home"), ["free-delivery"]],
    ["a member", purchase(2500, "store", true), ["loyalty"]],
    ["all three", purchase(15_000, "home", true), ["big-basket", "loyalty", "free-delivery"]],
  ])("applies the discounts of %s", (_, facts, expected) => {
    expect(applied(facts)).toEqual([...expected]);
  });

  test("reports how long a checkout takes", async () => {
    await reportDuration("retail/basic: one checkout", () => {
      engine.evaluate(purchase(15_000, "home", true));
    });
  });
});
