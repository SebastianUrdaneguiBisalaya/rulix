/**
 * Software support, basic: which team gets a new ticket.
 *
 * Problem: tickets wait in a shared inbox until somebody reads them and forwards them to the right
 * team. The support lead wants to change who gets what without asking for a new version.
 *
 * Rules, from the highest priority to the lowest. Only the first that applies counts.
 * - Security reports go to the security team, whoever sends them.
 * - Billing questions go to finance.
 * - Tickets of enterprise customers go to their dedicated team.
 * - Everything else goes to general support.
 *
 * Expected result: every ticket gets exactly one team, even when its data is incomplete.
 */
import { describe, expect, test } from "bun:test";

import { createEngine } from "@rulix/core";
import type { Facts } from "@rulix/core";

import { reportDuration } from "../duration";

const routing = createEngine({
  strategy: "first",
  rules: [
    {
      id: "security",
      priority: 30,
      when: { fact: "ticket.category", operator: "equal", value: "security" },
      then: { type: "assign", params: { team: "security" } },
    },
    {
      id: "billing",
      priority: 20,
      when: { fact: "ticket.category", operator: "in", value: ["invoice", "refund"] },
      then: { type: "assign", params: { team: "finance" } },
    },
    {
      id: "enterprise",
      priority: 10,
      when: { fact: "customer.plan", operator: "equal", value: "enterprise" },
      then: { type: "assign", params: { team: "enterprise" } },
    },
    { id: "general", when: { all: [] }, then: { type: "assign", params: { team: "general" } } },
  ],
});

const ticket = (category: string, plan: string): Facts => ({
  ticket: { category },
  customer: { plan },
});

const teamsFor = (facts: Facts) =>
  routing.evaluate(facts).outcomes.map(({ params }) => params?.["team"]);

describe("software support, basic", () => {
  test.each<[string, Facts, string]>([
    ["a security report of an enterprise customer", ticket("security", "enterprise"), "security"],
    ["a refund of an enterprise customer", ticket("refund", "enterprise"), "finance"],
    ["a bug of an enterprise customer", ticket("bug", "enterprise"), "enterprise"],
    ["a bug of a free customer", ticket("bug", "free"), "general"],
    ["a ticket without any data", {}, "general"],
  ])("assigns %s to one team", (_, facts, team) => {
    expect(teamsFor(facts)).toEqual([team]);
  });

  test("reports how long it takes to route a ticket", async () => {
    // The last rule matches, so all four are evaluated.
    await reportDuration("ticketing/basic: route one ticket", () => {
      routing.evaluate(ticket("bug", "free"));
    });
  });
});
