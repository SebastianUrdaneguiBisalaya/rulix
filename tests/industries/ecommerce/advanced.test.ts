/**
 * Online store, advanced: what happens after an order is paid.
 *
 * Problem: a paid order triggers work in other systems: invoicing, warehouse, loyalty points. Which
 * work applies changes often, the rules are stored in a database, the order arrives as JSON with
 * text typed by people, and any of those systems can be down.
 *
 * Rules, all of which apply when they match:
 * - Every order is invoiced first.
 * - An order with a gift is packed as a gift.
 * - The coupon DOUBLE, however it is typed, doubles the loyalty points on weekends.
 * - Otherwise, an order with a customer account earns the normal points.
 * - The warehouse is notified last.
 *
 * Expected result: the right work in the right order for each order, nothing done for an invalid
 * order, and a failure in one system that does not repeat the work already done when it is retried.
 */
import { describe, expect, test } from "bun:test";
import { z } from "zod";

import { ActionFailedError, createEngine } from "@rulix/core";
import type { Action, Engine, JsonValue, Operator } from "@rulix/core";
import { FactsValidationError, parseFacts, parseRules } from "@rulix/validation";

import { reportDuration } from "../duration";

// What the database returns.
const storedRules = JSON.stringify([
  { id: "invoice", priority: 100, when: { all: [] }, then: { type: "invoice" } },
  {
    id: "gift",
    priority: 50,
    when: { fact: "gift", operator: "equal", value: true },
    then: { type: "gift-wrap" },
  },
  {
    id: "double-points",
    group: "points",
    priority: 40,
    when: {
      all: [
        { fact: "coupon", operator: "equal", value: "DOUBLE", ignoreCase: true },
        { fact: "paidAt", operator: "isWeekend", value: true },
      ],
    },
    then: { type: "points", params: { multiplier: 2 } },
  },
  {
    id: "points",
    group: "points",
    priority: 30,
    when: { fact: "customerId", operator: "exists", value: true },
    then: { type: "points", params: { multiplier: 1 } },
  },
  { id: "warehouse", priority: 0, when: { all: [] }, then: { type: "warehouse" } },
]);

const orderSchema = z.object({
  id: z.string().min(1),
  coupon: z.string().trim().optional(),
  customerId: z.string().optional(),
  gift: z.boolean().default(false),
  paidAt: z.iso.datetime(),
});

/** Whether an ISO 8601 date in UTC falls on a Saturday or a Sunday. */
const isWeekend: Operator = (actual, expected) =>
  typeof actual === "string" && [0, 6].includes(new Date(actual).getUTCDay()) === expected;

const rules = parseRules(z.json().parse(JSON.parse(storedRules)));

/** The other systems, any of which can be down. */
const createSystems = () => {
  const log: string[] = [];
  const down = new Set<string>();

  const call: Action = async ({ type, params }) => {
    await Promise.resolve();

    if (down.has(type)) {
      throw new RangeError(`${type} is not available`);
    }
    log.push(params === undefined ? type : `${type} x${JSON.stringify(params["multiplier"])}`);
  };

  return { call, log, down };
};

const createPipeline = (call: Action): Engine =>
  createEngine({
    rules,
    operators: { isWeekend },
    actions: { invoice: call, "gift-wrap": call, points: call, warehouse: call },
    requireActions: true,
  });

const handlePaid = (engine: Engine, order: JsonValue, skipRuleIds: readonly string[] = []) =>
  engine.run(parseFacts(orderSchema, order), { skipRuleIds });

// 2026-12-26 is a Saturday.
const order = { id: "A-1", customerId: "C-9", coupon: " double ", paidAt: "2026-12-26T10:00:00Z" };

describe("online store, advanced", () => {
  test.each<[string, JsonValue, readonly string[]]>([
    ["a weekend order with the coupon", order, ["invoice", "points x2", "warehouse"]],
    [
      "the same coupon on a weekday",
      { ...order, paidAt: "2026-12-28T10:00:00Z" },
      ["invoice", "points x1", "warehouse"],
    ],
    [
      "a gift of a guest",
      { id: "A-2", gift: true, paidAt: "2026-12-28T10:00:00Z" },
      ["invoice", "gift-wrap", "warehouse"],
    ],
  ])("does the work of %s", async (_, input, expected) => {
    const systems = createSystems();

    await handlePaid(createPipeline(systems.call), input);

    expect(systems.log).toEqual([...expected]);
  });

  test("does nothing for an invalid order", () => {
    const systems = createSystems();
    const engine = createPipeline(systems.call);

    expect(() => handlePaid(engine, { ...order, paidAt: "yesterday" })).toThrow(
      FactsValidationError,
    );
    expect(systems.log).toEqual([]);
  });

  test("finishes the order on retry without repeating what was done", async () => {
    const systems = createSystems();
    const engine = createPipeline(systems.call);
    systems.down.add("points");

    const failure = await handlePaid(engine, order).then(
      () => undefined,
      (error: ActionFailedError) => error,
    );

    expect(failure).toBeInstanceOf(ActionFailedError);
    expect(failure).toMatchObject({ ruleId: "double-points", action: "points" });
    // What ran before stays done, and what comes after did not run.
    expect(systems.log).toEqual(["invoice"]);

    systems.down.clear();
    await handlePaid(engine, order, failure?.completedRuleIds);

    expect(systems.log).toEqual(["invoice", "points x2", "warehouse"]);
  });

  test("reports how long 1,000 orders take, with their actions", async () => {
    const orders = Array.from({ length: 1000 }, (_, index) => ({ ...order, id: `A-${index}` }));

    await reportDuration("ecommerce/advanced: process 1,000 orders", async () => {
      const engine = createPipeline(createSystems().call);

      await orders.reduce<Promise<void>>(async (previous, input) => {
        await previous;
        await handlePaid(engine, input);
      }, Promise.resolve());
    });
  }, 60_000);
});
