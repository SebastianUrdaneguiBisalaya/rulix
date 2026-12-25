/**
 * Government, basic: who is exempt from a procedure fee.
 *
 * Problem: a public office charges a fee to issue a certificate. Some citizens are exempt, and the
 * list changes by ordinance, so it cannot be fixed in the code of the counter system.
 *
 * Rules. One exemption is enough, and the first that applies is written on the receipt.
 * - People of 65 years or more.
 * - People with a registered disability.
 * - Households classified as extreme poverty.
 *
 * Expected result: each exempt citizen gets the legal ground of the exemption, and everybody else
 * pays.
 */
import { describe, expect, test } from "bun:test";

import { createEngine } from "@rulix/core";
import type { Facts } from "@rulix/core";

import { reportDuration } from "../duration";

const engine = createEngine({
  strategy: "first",
  rules: [
    {
      id: "older-adult",
      priority: 3,
      when: { fact: "age", operator: "greaterThanOrEqual", value: 65 },
      then: { type: "exempt" },
    },
    {
      id: "disability",
      priority: 2,
      when: { fact: "registeredDisability", operator: "equal", value: true },
      then: { type: "exempt" },
    },
    {
      id: "extreme-poverty",
      priority: 1,
      when: { fact: "household.classification", operator: "equal", value: "extreme-poverty" },
      then: { type: "exempt" },
    },
  ],
});

const groundsFor = (facts: Facts): readonly string[] =>
  engine.evaluate(facts).outcomes.map(({ ruleId }) => ruleId);

describe("government, basic", () => {
  test.each<[string, Facts, readonly string[]]>([
    ["a citizen of 65", { age: 65 }, ["older-adult"]],
    ["a citizen of 64", { age: 64 }, []],
    ["a young citizen with a disability", { age: 30, registeredDisability: true }, ["disability"]],
    [
      "a household in extreme poverty",
      { age: 30, household: { classification: "extreme-poverty" } },
      ["extreme-poverty"],
    ],
    ["two grounds", { age: 70, registeredDisability: true }, ["older-adult"]],
    ["a record without data", {}, []],
  ])("decides on %s", (_, facts, expected) => {
    expect(groundsFor(facts)).toEqual([...expected]);
  });

  test("reports how long it takes to decide", async () => {
    await reportDuration("government/basic: one citizen", () => {
      engine.evaluate({ age: 30, household: { classification: "none" } });
    });
  });
});
