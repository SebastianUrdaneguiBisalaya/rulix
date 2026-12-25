/**
 * Software support, intermediate: triage of a new ticket.
 *
 * Problem: a ticket needs several decisions at once: how urgent it is, which labels it gets and who
 * has to know. Part of the information is only in the text that the customer wrote.
 *
 * Rules:
 * - Urgency, only one: P1 when production is down for a paying customer, P2 when the text says that
 *   something is down, P3 for the rest.
 * - Label a possible data loss, whatever its urgency.
 * - Tell the account manager when the customer renews within 30 days and has two or more open
 *   tickets.
 *
 * Expected result: one urgency and every label and notice that applies. "Download" does not count as
 * "down".
 */
import { describe, expect, test } from "bun:test";

import { createEngine } from "@rulix/core";
import type { Condition, Facts, Operator, Rule } from "@rulix/core";

import { reportDuration } from "../duration";

/** Whether a text has a whole word, in upper or lower case. */
const hasWord: Operator = (actual, expected) =>
  typeof actual === "string" &&
  typeof expected === "string" &&
  actual
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .includes(expected.toLowerCase());

const rulesWith = (saysDown: Condition): readonly Rule[] => [
  {
    id: "p1",
    group: "urgency",
    priority: 20,
    when: {
      all: [
        saysDown,
        { fact: "ticket.environment", operator: "equal", value: "production" },
        { fact: "customer.plan", operator: "in", value: ["team", "enterprise"] },
      ],
    },
    then: { type: "urgency", params: { level: "P1" } },
  },
  {
    id: "p2",
    group: "urgency",
    priority: 10,
    when: saysDown,
    then: { type: "urgency", params: { level: "P2" } },
  },
  {
    id: "p3",
    group: "urgency",
    when: { all: [] },
    then: { type: "urgency", params: { level: "P3" } },
  },
  {
    id: "data-loss",
    when: {
      any: [
        { fact: "ticket.text", operator: "contains", value: "lost data", ignoreCase: true },
        { fact: "ticket.text", operator: "contains", value: "data loss", ignoreCase: true },
      ],
    },
    then: { type: "label" },
  },
  {
    id: "renewal-at-risk",
    when: {
      all: [
        { fact: "customer.daysToRenewal", operator: "lessThanOrEqual", value: 30 },
        { fact: "customer.openTickets", operator: "greaterThanOrEqual", value: 2 },
      ],
    },
    then: { type: "notify" },
  },
];

const triage = createEngine({
  rules: rulesWith({ fact: "ticket.text", operator: "hasWord", value: "down" }),
  operators: { hasWord },
});

const factsOf = (text: string, plan = "team", customer: Facts = {}): Facts => ({
  ticket: { text, environment: "production" },
  customer: { plan, daysToRenewal: 200, openTickets: 1, ...customer },
});

const decisionsOf = (facts: Facts): readonly string[] =>
  triage.evaluate(facts).outcomes.map(({ ruleId }) => ruleId);

describe("software support, intermediate", () => {
  test.each<[string, Facts, readonly string[]]>([
    ["an outage of a paying customer", factsOf("The API is DOWN!"), ["p1"]],
    ["an outage of a free customer", factsOf("The API is down", "free"), ["p2"]],
    ["a question", factsOf("How do I export a report?"), ["p3"]],
    [
      "an outage with data loss before a renewal",
      factsOf("Down since 9:00, and we LOST DATA", "enterprise", {
        daysToRenewal: 30,
        openTickets: 2,
      }),
      ["p1", "data-loss", "renewal-at-risk"],
    ],
    ["a word that contains another", factsOf("The download button is grey"), ["p3"]],
  ])("triages %s", (_, facts, expected) => {
    expect(decisionsOf(facts)).toEqual([...expected]);
  });

  test("would treat a download as an outage with contains", () => {
    const naive = createEngine({
      rules: rulesWith({ fact: "ticket.text", operator: "contains", value: "down" }),
    });

    expect(naive.evaluate(factsOf("The download button is grey")).outcomes[0]?.ruleId).toBe("p1");
  });

  test("reports how long it takes to triage a ticket", async () => {
    const facts = factsOf("The dashboard shows old numbers after the last update. ".repeat(10));

    await reportDuration("ticketing/intermediate: triage one ticket of 550 characters", () => {
      triage.evaluate(facts);
    });
  });
});
