import { describe, expect, test } from "bun:test";

import { InvalidFactPathError, readFact } from "@rulix/core";
import type { Facts } from "@rulix/core";

const facts: Facts = {
  cart: { total: 120, coupon: null, items: [{ sku: "A-1" }, { sku: "B-2" }] },
  customer: { name: "Ana", vip: false, visits: 0, note: "", phone: undefined },
  matrix: [[1, 2]],
};

describe("readFact", () => {
  test("reads nested values and array items", () => {
    expect(readFact(facts, "cart.total")).toBe(120);
    expect(readFact(facts, "cart.items.1.sku")).toBe("B-2");
    expect(readFact(facts, "matrix.0.1")).toBe(2);
    expect(readFact(facts, "cart.items.length")).toBe(2);
    expect(readFact(facts, "cart.items")).toEqual([{ sku: "A-1" }, { sku: "B-2" }]);
  });

  test("keeps falsy values", () => {
    expect(readFact(facts, "cart.coupon")).toBeNull();
    expect(readFact(facts, "customer.vip")).toBe(false);
    expect(readFact(facts, "customer.visits")).toBe(0);
    expect(readFact(facts, "customer.note")).toBe("");
  });

  test.each([
    "order",
    "cart.discount",
    "cart.discount.amount",
    "cart.coupon.code",
    "customer.phone.number",
    "cart.total.amount",
    "customer.name.length",
    "cart.items.2",
    "cart.items.-1",
    "cart.items.01",
  ])("returns undefined for the missing value %p", (path) => {
    expect(readFact(facts, path)).toBeUndefined();
  });

  test("does not read inherited properties", () => {
    const parent = { secret: "hidden" };
    const child: Facts = {};
    Object.setPrototypeOf(child, parent);

    expect(readFact({ child }, "child.secret")).toBeUndefined();
    expect(readFact(facts, "toString")).toBeUndefined();
    expect(readFact(facts, "cart.hasOwnProperty")).toBeUndefined();
    expect(readFact(facts, "cart.items.map")).toBeUndefined();
  });

  test.each(["__proto__", "constructor", "cart.__proto__.total", "cart.constructor.prototype"])(
    "rejects the forbidden path %p",
    (path) => {
      expect(() => readFact(facts, path)).toThrow(InvalidFactPathError);
    },
  );

  test("rejects a forbidden segment even when the facts own that key", () => {
    const owned: Facts = { ["__proto__"]: { admin: true } };

    expect(() => readFact(owned, "__proto__.admin")).toThrow(InvalidFactPathError);
  });

  test.each(["", ".", "cart.", ".cart", "cart..total"])("rejects the malformed path %p", (path) => {
    expect(() => readFact(facts, path)).toThrow(InvalidFactPathError);
  });

  test("does not mutate the facts", () => {
    const original: Facts = { cart: { items: [{ sku: "A-1" }] } };
    const copy = structuredClone(original);

    readFact(original, "cart.items.0.sku");
    readFact(original, "cart.missing.value");

    expect(original).toEqual(copy);
  });
});
