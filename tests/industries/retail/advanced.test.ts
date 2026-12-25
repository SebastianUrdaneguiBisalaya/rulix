/**
 * Retail, advanced: the end-of-day review of perishable stock.
 *
 * Problem: every evening each product on the shelves needs one decision: withdraw it, mark it down,
 * or leave its price. The rules come from the database, the stock records come from another system
 * and can be wrong, and an auditor can ask why a product got its price.
 *
 * Rules, from the highest priority to the lowest. Only the first that applies counts.
 * - Recalled or expired products are withdrawn.
 * - Infant formula is never marked down, as some countries require by law.
 * - Perishables that expire tomorrow are half price.
 * - Bakery is 40% off from 19:00.
 * - Products with stock for more days than they have left are 30% off, within three days of
 *   expiry. This needs a custom operator, because a rule compares one fact with a fixed value.
 *
 * Expected result: the right task list, invalid records rejected with the path of each problem, and
 * an explanation for the auditor.
 */
import { describe, expect, test } from "bun:test";
import { z } from "zod";

import { createEngine } from "@rulix/core";
import type { Action, Engine, JsonValue, Operator } from "@rulix/core";
import { FactsValidationError, parseFacts, parseRules } from "@rulix/validation";

import { reportDuration } from "../duration";

// What the database returns.
const storedRules = JSON.stringify([
  {
    id: "withdraw",
    priority: 100,
    when: {
      any: [
        { fact: "sku", operator: "in", value: ["YOG-13"] },
        { fact: "daysToExpiry", operator: "lessThanOrEqual", value: 0 },
      ],
    },
    then: { type: "withdraw" },
  },
  {
    id: "infant-formula",
    priority: 90,
    when: { fact: "category", operator: "equal", value: "infant-formula" },
    then: { type: "keep-price" },
  },
  {
    id: "last-day",
    priority: 50,
    when: {
      all: [
        { fact: "category", operator: "in", value: ["dairy", "meat", "bakery"] },
        { fact: "daysToExpiry", operator: "equal", value: 1 },
      ],
    },
    then: { type: "markdown", params: { percent: 50 } },
  },
  {
    id: "evening-bakery",
    priority: 40,
    when: {
      all: [
        { fact: "category", operator: "equal", value: "bakery" },
        { fact: "hour", operator: "greaterThanOrEqual", value: 19 },
      ],
    },
    then: { type: "markdown", params: { percent: 40 } },
  },
  {
    id: "overstock",
    priority: 30,
    when: {
      all: [
        { fact: "daysToExpiry", operator: "lessThanOrEqual", value: 3 },
        { fact: "inventory", operator: "outlastsDays", value: 0 },
      ],
    },
    then: { type: "markdown", params: { percent: 30 } },
  },
]);

const productSchema = z.object({
  sku: z.string().min(1),
  category: z.string().min(1),
  daysToExpiry: z.number().int(),
  hour: z.number().int().min(0).max(23),
  inventory: z.object({
    units: z.number().int().nonnegative(),
    soldPerDay: z.number().positive(),
    daysToExpiry: z.number().int(),
  }),
});

type Product = z.output<typeof productSchema>;

/** Whether the stock lasts more days than the product has left, plus `value` days of margin. */
const outlastsDays: Operator = (actual, margin) => {
  const stock = productSchema.shape.inventory.safeParse(actual);

  return (
    stock.success &&
    typeof margin === "number" &&
    stock.data.units / stock.data.soldPerDay > stock.data.daysToExpiry + margin
  );
};

const product = (
  sku: string,
  category: string,
  daysToExpiry: number,
  units = 5,
  hour = 20,
): Product => ({
  sku,
  category,
  daysToExpiry,
  hour,
  inventory: { units, soldPerDay: 4, daysToExpiry },
});

const rulesFromStorage = (): JsonValue => z.json().parse(JSON.parse(storedRules));

const createReview = (tasks: string[]): Engine => {
  const record: Action = ({ type, params }, facts) => {
    const percent = params?.["percent"];
    tasks.push(
      [type, facts["sku"], percent]
        .filter((part) => typeof part === "string" || typeof part === "number")
        .join(" "),
    );
  };

  return createEngine({
    rules: parseRules(rulesFromStorage()),
    strategy: "first",
    operators: { outlastsDays },
    actions: { withdraw: record, markdown: record, "keep-price": record },
    // A decision that nobody carries out is a mistake here.
    requireActions: true,
  });
};

const shelf: readonly Product[] = [
  product("YOG-13", "dairy", 9),
  product("HAM-02", "meat", -1),
  product("FOR-01", "infant-formula", 1),
  product("MLK-07", "dairy", 1),
  product("BRD-01", "bakery", 5),
  product("BRD-02", "bakery", 5, 5, 12),
  product("CHS-04", "dairy", 3, 40),
  product("CHS-05", "dairy", 3, 8),
  product("RIC-09", "grocery", 200, 900),
];

describe("retail, advanced", () => {
  test("makes one decision for each product that needs one", async () => {
    const tasks: string[] = [];
    const review = createReview(tasks);

    // One at a time, so that the tasks keep the order of the shelf.
    await shelf.reduce<Promise<void>>(async (previous, facts) => {
      await previous;
      await review.run(facts);
    }, Promise.resolve());

    expect(tasks).toEqual([
      "withdraw YOG-13",
      "withdraw HAM-02",
      "keep-price FOR-01",
      "markdown MLK-07 50",
      "markdown BRD-01 40",
      "markdown CHS-04 30",
    ]);
  });

  test("rejects a wrong stock record with the path of each problem", () => {
    const record = { sku: "EGG-01", category: "dairy", daysToExpiry: "soon", hour: 20 };

    expect(() => parseFacts(productSchema, record)).toThrow(FactsValidationError);
    expect(() => parseFacts(productSchema, record)).toThrow(/daysToExpiry[\s\S]*inventory/u);
  });

  test("explains a price to an auditor", () => {
    const { explanation } = createReview([]).explain(product("CHS-04", "dairy", 3, 40));

    expect(explanation.map(({ ruleId, matched }) => [ruleId, matched])).toEqual([
      ["withdraw", false],
      ["infant-formula", false],
      ["last-day", false],
      ["evening-bakery", false],
      ["overstock", true],
    ]);
  });

  test("reports how long the review of 5,000 products takes", async () => {
    const stock = Array.from({ length: 5000 }, (_, index) =>
      product(`SKU-${index}`, index % 2 === 0 ? "dairy" : "grocery", index % 10, index % 60),
    );
    const review = createReview([]);

    await reportDuration("retail/advanced: validate and review 5,000 products", () => {
      for (const facts of stock) {
        review.evaluate(parseFacts(productSchema, facts));
      }
    });
  }, 60_000);
});
