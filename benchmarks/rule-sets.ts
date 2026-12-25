import type { Condition, Facts, Rule } from "@rulix/core";

/** Facts of an order, with the nesting that real applications usually have. */
export const facts: Facts = {
  cart: { total: 420, coupon: "SAVE10", items: [{ sku: "A-1" }, { sku: "B-2" }] },
  customer: { tier: "gold", visits: 12, address: { country: "PE", city: "Lima" } },
};

// Every third rule does not match, so evaluations take both paths.
const conditionFor = (index: number): Condition => ({
  all: [
    { fact: "cart.total", operator: "greaterThanOrEqual", value: index % 3 === 0 ? 1000 : 100 },
    {
      any: [
        { fact: "customer.tier", operator: "in", value: ["silver", "gold"] },
        { fact: "cart.items.0.sku", operator: "startsWith", value: "Z-" },
      ],
    },
    { not: { fact: "customer.address.country", operator: "equal", value: "CL" } },
  ],
});

/** Builds the same rules on every run: five comparisons each, nested three levels deep. */
export const createRules = (count: number): readonly Rule[] =>
  Array.from({ length: count }, (_, index) => ({
    id: `rule-${index}`,
    priority: index % 10,
    when: conditionFor(index),
    then: { type: "discount", params: { percent: index % 50 } },
  }));
