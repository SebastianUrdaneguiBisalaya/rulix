/**
 * Retail, intermediate: checkout with legal limits and offers per product.
 *
 * Problem: a sale can be forbidden (alcohol to minors or at night), and some offers depend on one
 * line of the receipt while others depend on the whole cart.
 *
 * Rules:
 * - Alcohol is not sold to anyone under 18, nor from 23:00 to 06:00. The first legal limit that
 *   applies blocks the sale.
 * - A coupon takes 5.00 off purchases of 50.00 or more.
 * - Beverages are three for the price of two.
 *
 * Expected result: a forbidden sale is blocked with its reason. Otherwise the receipt has the right
 * total in cents.
 *
 * A rule reads one set of facts and cannot loop over the lines of a cart, so the cart and each line
 * are evaluated by their own engine, and the application adds up the amounts.
 */
import { describe, expect, test } from "bun:test";

import { createEngine } from "@rulix/core";

import { reportDuration } from "../duration";

type Line = {
  readonly category: string;
  readonly quantity: number;
  readonly unitCents: number;
};

type Sale = {
  readonly age: number;
  readonly hour: number;
  readonly coupons: readonly string[];
  readonly lines: readonly Line[];
};

const alcohol = { fact: "cart.categories", operator: "contains", value: "alcohol" };

const legal = createEngine({
  strategy: "first",
  rules: [
    {
      id: "minor",
      priority: 2,
      when: { all: [alcohol, { fact: "customer.age", operator: "lessThan", value: 18 }] },
      then: { type: "block" },
    },
    {
      id: "night",
      priority: 1,
      when: {
        all: [
          alcohol,
          {
            any: [
              { fact: "hour", operator: "greaterThanOrEqual", value: 23 },
              { fact: "hour", operator: "lessThan", value: 6 },
            ],
          },
        ],
      },
      then: { type: "block" },
    },
  ],
});

const cartOffers = createEngine({
  rules: [
    {
      id: "coupon",
      when: {
        all: [
          { fact: "cart.coupons", operator: "contains", value: "FRESH5" },
          { fact: "cart.subtotalCents", operator: "greaterThanOrEqual", value: 5000 },
        ],
      },
      then: { type: "amount-off", params: { cents: 500 } },
    },
  ],
});

const lineOffers = createEngine({
  rules: [
    {
      id: "three-for-two",
      when: {
        all: [
          { fact: "category", operator: "equal", value: "beverages" },
          { fact: "quantity", operator: "greaterThanOrEqual", value: 3 },
        ],
      },
      then: { type: "one-free-in", params: { units: 3 } },
    },
  ],
});

const lineCents = (line: Line): number => {
  const [offer] = lineOffers.evaluate(line).outcomes;
  const units = offer?.params?.["units"];
  const free = typeof units === "number" ? Math.floor(line.quantity / units) : 0;

  return (line.quantity - free) * line.unitCents;
};

const checkout = ({ age, hour, coupons, lines }: Sale) => {
  const categories = lines.map(({ category }) => category);
  const [block] = legal.evaluate({ cart: { categories }, customer: { age }, hour }).outcomes;

  if (block !== undefined) {
    return { blockedBy: block.ruleId };
  }

  const subtotalCents = lines.reduce((sum, line) => sum + lineCents(line), 0);
  const { outcomes } = cartOffers.evaluate({ cart: { coupons, subtotalCents } });
  const off = outcomes.reduce((sum, { params }) => {
    const cents = params?.["cents"];
    return sum + (typeof cents === "number" ? cents : 0);
  }, 0);

  return { totalCents: subtotalCents - off };
};

const sale: Sale = {
  age: 30,
  hour: 18,
  coupons: ["FRESH5"],
  lines: [
    { category: "beverages", quantity: 7, unitCents: 300 },
    { category: "alcohol", quantity: 2, unitCents: 2500 },
    { category: "produce", quantity: 3, unitCents: 200 },
  ],
};

describe("retail, intermediate", () => {
  // Beverages: 7 units with 2 free are 1500. Wine 5000 and fruit 600. The coupon takes 500 off.
  test("adds the offers of the lines and of the cart", () => {
    expect(checkout(sale)).toEqual({ totalCents: 6600 });
  });

  // The coupon needs 50.00 after the line offers, and six drinks cost 12.00 once two are free.
  test("counts the cart offers after the line offers", () => {
    const drinks = { ...sale, lines: [{ category: "beverages", quantity: 6, unitCents: 300 }] };

    expect(checkout(drinks)).toEqual({ totalCents: 1200 });
  });

  test.each<[string, Partial<Sale>, string]>([
    ["a minor", { age: 17 }, "minor"],
    ["a sale at 23:00", { hour: 23 }, "night"],
    ["a sale at 05:00", { hour: 5 }, "night"],
    ["a minor at night, by the first limit", { age: 17, hour: 2 }, "minor"],
  ])("blocks alcohol for %s", (_, change, blockedBy) => {
    expect(checkout({ ...sale, ...change })).toEqual({ blockedBy });
  });

  test("sells other products to a minor at night", () => {
    const fruit = { ...sale, age: 15, hour: 2, lines: sale.lines.slice(2) };

    expect(checkout(fruit)).toEqual({ totalCents: 600 });
  });

  test("reports how long a checkout with 50 lines takes", async () => {
    const lines = Array.from({ length: 50 }, (_, index) => ({
      category: index % 5 === 0 ? "beverages" : "grocery",
      quantity: (index % 4) + 1,
      unitCents: 250,
    }));

    await reportDuration("retail/intermediate: checkout with 50 lines", () => {
      checkout({ ...sale, lines });
    });
  });
});
