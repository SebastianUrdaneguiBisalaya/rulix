/**
 * Government, advanced: eligibility for a housing subsidy.
 *
 * Problem: thousands of households apply. The ministry publishes the rules, each resolution must be
 * explained to the applicant and to an auditor, and a household must never be approved because a
 * document is missing. The records have personal data.
 *
 * Rules. An application is rejected when any of these applies, and approved otherwise.
 * - The household income is above the limit of its region.
 * - A member of the household owns a property.
 * - The household has no dependents: no member under 18 or with a disability.
 * - A member has not had their identity verified.
 * - The list of members is missing or empty.
 *
 * Expected result: every rejection with all its grounds, an approval only for complete records, and
 * an explanation that can be stored without the names of the members.
 */
import { describe, expect, test } from "bun:test";
import { z } from "zod";

import { createEngine } from "@rulix/core";
import { parseFacts, parseRules } from "@rulix/validation";

import { reportDuration } from "../duration";

// What the ministry publishes. "Every member is verified" is written as "no member is unverified".
const publishedRules = JSON.stringify([
  {
    id: "income-above-limit",
    when: { fact: "income", operator: "greaterThan", valueFrom: "incomeLimit" },
    then: { type: "reject" },
  },
  {
    id: "owns-property",
    when: { some: "members", where: { fact: "ownsProperty", operator: "equal", value: true } },
    then: { type: "reject" },
  },
  {
    id: "no-dependents",
    when: {
      not: {
        some: "members",
        where: {
          any: [
            { fact: "age", operator: "lessThan", value: 18 },
            { fact: "disability", operator: "equal", value: true },
          ],
        },
      },
    },
    then: { type: "reject" },
  },
  {
    id: "unverified-member",
    when: { some: "members", where: { fact: "verified", operator: "notEqual", value: true } },
    then: { type: "reject" },
  },
  {
    id: "no-members",
    when: { not: { some: "members", where: { all: [] } } },
    then: { type: "reject" },
  },
]);

const engine = createEngine({ rules: parseRules(z.json().parse(JSON.parse(publishedRules))) });

const applicationSchema = z.object({
  id: z.string().min(1),
  income: z.number().nonnegative(),
  incomeLimit: z.number().positive(),
  // `z.object` drops the names, so that they reach neither the rules nor the explanation.
  members: z.array(
    z.object({
      age: z.number().int().nonnegative(),
      ownsProperty: z.boolean(),
      disability: z.boolean().default(false),
      verified: z.boolean().optional(),
    }),
  ),
});

const adult = { name: "Rosa Quispe", age: 40, ownsProperty: false, verified: true };
const child = { name: "Luis Quispe", age: 8, ownsProperty: false, verified: true };
const household = { id: "H-1", income: 1200, incomeLimit: 2000, members: [adult, child] };

const groundsFor = (application: z.input<typeof applicationSchema>): readonly string[] =>
  engine.evaluate(parseFacts(applicationSchema, application)).outcomes.map(({ ruleId }) => ruleId);

describe("government, advanced", () => {
  test.each<[string, z.input<typeof applicationSchema>, readonly string[]]>([
    ["a complete and eligible household", household, []],
    ["an income equal to the limit", { ...household, income: 2000 }, []],
    ["an income above the limit", { ...household, income: 2001 }, ["income-above-limit"]],
    [
      "an owner without dependents",
      { ...household, members: [{ ...adult, ownsProperty: true }] },
      ["owns-property", "no-dependents"],
    ],
    [
      "a member without verification",
      { ...household, members: [adult, { age: 8, ownsProperty: false }] },
      ["unverified-member"],
    ],
    ["an empty household", { ...household, members: [] }, ["no-dependents", "no-members"]],
  ])("resolves %s", (_, application, grounds) => {
    expect(groundsFor(application)).toEqual([...grounds]);
  });

  test("explains a resolution without the names of the members", () => {
    const facts = parseFacts(applicationSchema, household);
    const stored = JSON.stringify(engine.explain(facts));

    expect(stored).not.toContain("Quispe");
    // The values that the rules read are in the explanation, and they are personal data too.
    expect(stored).toContain('"actual":1200');
  });

  const applications = Array.from({ length: 1000 }, (_, index) =>
    parseFacts(applicationSchema, {
      ...household,
      id: `H-${index}`,
      income: 1000 + (index % 2000),
    }),
  );

  test("reports how long 1,000 resolutions take", async () => {
    await reportDuration("government/advanced: evaluate 1,000 applications", () => {
      for (const facts of applications) {
        engine.evaluate(facts);
      }
    });
  }, 60_000);

  test("reports how long 1,000 explained resolutions take", async () => {
    await reportDuration("government/advanced: explain 1,000 applications", () => {
      for (const facts of applications) {
        engine.explain(facts);
      }
    });
  }, 60_000);
});
