import { describe, expect, test } from "bun:test";

import {
  createEngine,
  InvalidRuleError,
  OperatorConflictError,
  RulixError,
  UnknownOperatorError,
} from "@rulix/core";
import type { Facts, Operator, Rule } from "@rulix/core";

const sameRegion: Operator = (actual, expected) =>
  typeof actual === "string" &&
  typeof expected === "string" &&
  actual.slice(0, 2) === expected.slice(0, 2);

// Plain data, with the operator referenced by name only.
const rules: readonly Rule[] = [
  {
    id: "local",
    when: { not: { not: { fact: "region", operator: "sameRegion", value: "PE-LIM" } } },
    then: { type: "approve" },
  },
];

const idsOf = (facts: Facts): readonly string[] =>
  createEngine({ rules, operators: { sameRegion } })
    .evaluate(facts)
    .outcomes.map(({ ruleId }) => ruleId);

describe("custom operators", () => {
  test("are used by name in rules loaded from JSON", () => {
    expect(idsOf({ region: "PE-CAL" })).toEqual(["local"]);
    expect(idsOf({ region: "CL-SCL" })).toEqual([]);
  });

  test("receive undefined when the fact is missing", () => {
    expect(idsOf({})).toEqual([]);
  });

  test("keep working after the given object changes", () => {
    const operators: Record<string, Operator> = { sameRegion };
    const engine = createEngine({ rules, operators });

    operators["sameRegion"] = () => false;

    expect(engine.evaluate({ region: "PE-CAL" }).outcomes).toHaveLength(1);
  });

  test("must be registered in the engine that uses them", () => {
    expect(() => createEngine({ rules })).toThrow(InvalidRuleError);

    try {
      createEngine({ rules });
    } catch (error) {
      expect(error).toHaveProperty("cause", expect.any(UnknownOperatorError));
    }
  });

  test.each(["equal", "notIn"])("cannot replace the built-in operator %s", (name) => {
    const create = (): void => {
      createEngine({ rules: [], operators: { [name]: sameRegion } });
    };

    expect(create).toThrow(OperatorConflictError);
    expect(create).toThrow(RulixError);
  });

  test("let their own errors reach the caller", () => {
    const failure = new RangeError("region service");
    const engine = createEngine({
      rules,
      operators: {
        sameRegion: () => {
          throw failure;
        },
      },
    });

    expect(() => engine.evaluate({ region: "PE-CAL" })).toThrow(failure);
  });
});
