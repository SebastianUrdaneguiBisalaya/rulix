/**
 * Software support, advanced: a monitor of response times for many customers.
 *
 * Problem: a support platform serves many companies, and each one writes its own escalation rules. A
 * job reviews the open tickets every few minutes. A mistake in the rules of one company must not
 * stop the others, and nobody wants the same alert at every review.
 *
 * Rules of the company "acme":
 * - Escalate a ticket that has waited longer than its agreed time, unless it was already escalated.
 * - Call the engineer on duty, before anything else, when any message of a P1 ticket reports a
 *   security problem.
 * Rules of the company "globex":
 * - Close a ticket that has waited 7 days for its customer.
 *
 * Expected result: each ticket follows the rules of its own company, an alert is sent once, and the
 * company with wrong rules is reported with the path of the problem.
 */
import { describe, expect, test } from "bun:test";
import { z } from "zod";

import { createEngine } from "@rulix/core";
import type { Action, Engine, JsonValue } from "@rulix/core";
import { parseFacts, parseRules, RulesValidationError } from "@rulix/validation";

import { reportDuration } from "../duration";

// What the database returns for each company.
const storedRules: Readonly<Record<string, JsonValue>> = {
  acme: [
    {
      id: "overdue",
      when: {
        all: [
          { fact: "waitingMinutes", operator: "greaterThan", valueFrom: "agreedMinutes" },
          { fact: "escalatedAt", operator: "exists", value: false },
        ],
      },
      then: { type: "escalate" },
    },
    {
      id: "security-message",
      priority: 10,
      when: {
        all: [
          { fact: "urgency", operator: "equal", value: "P1" },
          { fact: "escalatedAt", operator: "exists", value: false },
          {
            some: "messages",
            where: {
              all: [
                { fact: "author", operator: "equal", value: "customer" },
                { fact: "labels", operator: "contains", value: "security" },
              ],
            },
          },
        ],
      },
      then: { type: "page" },
    },
  ],
  globex: [
    {
      id: "abandoned",
      when: {
        all: [
          { fact: "status", operator: "equal", value: "waiting-for-customer" },
          { fact: "waitingMinutes", operator: "greaterThanOrEqual", value: 10_080 },
        ],
      },
      then: { type: "close" },
    },
  ],
  // Someone wrote `operater`.
  initech: [
    {
      id: "typo",
      when: { all: [{ fact: "urgency", operater: "equal", value: "P1" }] },
      then: { type: "page" },
    },
  ],
};

const ticketSchema = z.object({
  id: z.string().min(1),
  company: z.string().min(1),
  urgency: z.enum(["P1", "P2", "P3"]),
  status: z.enum(["open", "waiting-for-customer"]),
  waitingMinutes: z.number().nonnegative(),
  agreedMinutes: z.number().positive(),
  escalatedAt: z.iso.datetime().optional(),
  messages: z.array(z.object({ author: z.string(), labels: z.array(z.string()) })),
});

type Ticket = z.output<typeof ticketSchema>;

/** Creates one engine per company and sets aside the companies whose rules are wrong. */
const createMonitor = (record: Action) => {
  const engines = new Map<string, Engine>();
  const rejected = new Map<string, readonly string[]>();

  for (const [company, stored] of Object.entries(storedRules)) {
    try {
      const engine = createEngine({
        rules: parseRules(stored),
        actions: { escalate: record, page: record, close: record },
        // Every company shares the actions and uses only some of them.
        allowUnusedActions: true,
        requireActions: true,
      });
      engines.set(company, engine);
    } catch (error) {
      if (!(error instanceof RulesValidationError)) {
        throw error;
      }
      rejected.set(
        company,
        error.issues.map(({ path }) => path.join(".")),
      );
    }
  }

  return { engines, rejected };
};

const ticket = (id: string, company: string, change: Partial<Ticket> = {}): Ticket => ({
  id,
  company,
  urgency: "P2",
  status: "open",
  waitingMinutes: 10,
  agreedMinutes: 60,
  messages: [{ author: "customer", labels: [] }],
  ...change,
});

const review = async (
  engines: ReadonlyMap<string, Engine>,
  tickets: readonly Ticket[],
): Promise<void> => {
  // One ticket at a time, so that the alerts keep the order of the tickets.
  await tickets.reduce<Promise<void>>(async (previous, input) => {
    await previous;
    await engines.get(input.company)?.run(parseFacts(ticketSchema, input));
  }, Promise.resolve());
};

const alertsFor = async (tickets: readonly Ticket[]): Promise<readonly string[]> => {
  const alerts: string[] = [];
  const { engines } = createMonitor(({ type }, facts) => {
    alerts.push(`${type} ${JSON.stringify(facts["id"])}`);
  });

  await review(engines, tickets);
  return alerts;
};

const security = [
  { author: "customer", labels: [] },
  { author: "customer", labels: ["security"] },
];

describe("software support, advanced", () => {
  test("follows the rules of each company", async () => {
    const week = { status: "waiting-for-customer", waitingMinutes: 10_080 } as const;

    expect(
      await alertsFor([
        ticket("A-1", "acme"),
        ticket("A-2", "acme", { waitingMinutes: 61 }),
        ticket("A-3", "acme", { urgency: "P1", waitingMinutes: 61, messages: security }),
        ticket("A-4", "acme", { urgency: "P2", messages: security }),
        ticket("G-1", "globex", week),
        ticket("G-2", "globex", { waitingMinutes: 10_080 }),
      ]),
    ).toEqual(['escalate "A-2"', 'page "A-3"', 'escalate "A-3"', 'close "G-1"']);
  });

  test("needs both conditions in the same message", async () => {
    const messages = [
      { author: "customer", labels: [] },
      { author: "agent", labels: ["security"] },
    ];

    expect(await alertsFor([ticket("A-5", "acme", { urgency: "P1", messages })])).toEqual([]);
  });

  // The engine remembers nothing between reviews, so the ticket says that it was escalated.
  test("alerts once when the ticket records its escalation", async () => {
    const overdue = ticket("A-6", "acme", { waitingMinutes: 61 });
    const recorded = { ...overdue, waitingMinutes: 66, escalatedAt: "2026-12-25T10:00:00Z" };

    expect(await alertsFor([overdue, overdue])).toHaveLength(2);
    expect(await alertsFor([overdue, recorded])).toHaveLength(1);
  });

  test("sets aside a company with wrong rules and keeps the others", () => {
    const { engines, rejected } = createMonitor(() => {});

    expect([...engines.keys()]).toEqual(["acme", "globex"]);
    expect([...rejected.keys()]).toEqual(["initech"]);
    expect(rejected.get("initech")).toContain("0.when.all.0.operator");
  });

  test("reports how long a review of 2,000 tickets takes", async () => {
    const { engines } = createMonitor(() => {});
    const tickets = Array.from({ length: 2000 }, (_, index) =>
      ticket(`T-${index}`, index % 2 === 0 ? "acme" : "globex", {
        urgency: index % 10 === 0 ? "P1" : "P3",
        waitingMinutes: index % 120,
        messages: Array.from({ length: 10 }, () => ({ author: "customer", labels: ["bug"] })),
      }),
    );

    await reportDuration("ticketing/advanced: validate and review 2,000 tickets", () =>
      review(engines, tickets),
    );
  }, 60_000);
});
