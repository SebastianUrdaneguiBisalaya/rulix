import { describe, expect, test } from "bun:test";

import {
  ActionFailedError,
  FactsValidationError,
  InvalidDateTimeError,
  InvalidFactPathError,
  InvalidRuleError,
  InvalidStrategyError,
  OperatorConflictError,
  RulesValidationError,
  RulixError,
  UnknownOperatorError,
  UnusedActionError,
} from "@rulix/errors";
import type { RulixErrorCode } from "@rulix/errors";

interface ErrorCase {
  readonly error: RulixError;
  readonly name: string;
  readonly code: RulixErrorCode;
  readonly message: string;
}

const cause = new Error("root cause");

const cases: ErrorCase[] = [
  {
    error: new InvalidRuleError({ ruleId: "vip", reason: "the id is repeated" }),
    name: "InvalidRuleError",
    code: "INVALID_RULE",
    message: 'Rule "vip" is invalid: the id is repeated',
  },
  {
    error: new InvalidFactPathError({ path: "cart..total", reason: "it has an empty segment" }),
    name: "InvalidFactPathError",
    code: "INVALID_FACT_PATH",
    message: 'Fact path "cart..total" is invalid: it has an empty segment',
  },
  {
    error: new UnknownOperatorError("almostEqual"),
    name: "UnknownOperatorError",
    code: "UNKNOWN_OPERATOR",
    message: 'Operator "almostEqual" does not exist',
  },
  {
    error: new ActionFailedError({ ruleId: "vip", action: "notify", cause }),
    name: "ActionFailedError",
    code: "ACTION_FAILED",
    message: 'Action "notify" of rule "vip" failed: root cause',
  },
  {
    error: new RulesValidationError([
      { path: [0, "when", "fact"], message: "Expected a string" },
      { path: [1, "id"], message: "Required" },
    ]),
    name: "RulesValidationError",
    code: "RULES_VALIDATION_FAILED",
    message: "Rules failed validation\n- 0.when.fact: Expected a string\n- 1.id: Required",
  },
  {
    error: new FactsValidationError([{ path: [], message: "Expected an object" }]),
    name: "FactsValidationError",
    code: "FACTS_VALIDATION_FAILED",
    message: "Facts failed validation\n- Expected an object",
  },
];

describe("specific errors", () => {
  test.each(cases)("$name has a stable code and message", ({ error, name, code, message }) => {
    expect(error).toBeInstanceOf(RulixError);
    expect(error.name).toBe(name);
    expect(error.code).toBe(code);
    expect(error.message).toBe(message);
  });

  test("uses a different code for each error", () => {
    expect(new Set(cases.map(({ error }) => error.code)).size).toBe(cases.length);
  });

  test("keeps the details that identify the failure", () => {
    const issues = [{ path: ["cart", "total"], message: "Required" }];

    expect(new InvalidRuleError({ ruleId: "vip", reason: "x", cause })).toMatchObject({
      ruleId: "vip",
      cause,
    });
    expect(new InvalidFactPathError({ path: "a..b", reason: "x" }).path).toBe("a..b");
    expect(new UnknownOperatorError("almostEqual").operator).toBe("almostEqual");
    expect(new ActionFailedError({ ruleId: "vip", action: "notify", cause })).toMatchObject({
      ruleId: "vip",
      action: "notify",
      cause,
    });
    expect(new RulesValidationError(issues).issues).toEqual(issues);
    expect(new FactsValidationError(issues).issues).toEqual(issues);
  });

  test("has no cause when none is given", () => {
    expect("cause" in new InvalidRuleError({ ruleId: "vip", reason: "x" })).toBe(false);
  });
});

test("OperatorConflictError names the taken operator", () => {
  const error = new OperatorConflictError("equal");

  expect(error).toBeInstanceOf(RulixError);
  expect(error.code).toBe("OPERATOR_CONFLICT");
  expect(error.operator).toBe("equal");
  expect(error.message).toContain("equal");
});

test("UnusedActionError names the action that would never run", () => {
  const error = new UnusedActionError("discont");

  expect(error).toBeInstanceOf(RulixError);
  expect(error.code).toBe("UNUSED_ACTION");
  expect(error.action).toBe("discont");
  expect(error.message).toContain("discont");
});

test("ActionFailedError lists the rules that had finished", () => {
  const details = { ruleId: "b", action: "send", cause: new RangeError("down") };

  expect(new ActionFailedError(details).completedRuleIds).toEqual([]);
  expect(new ActionFailedError({ ...details, completedRuleIds: ["a"] }).completedRuleIds).toEqual([
    "a",
  ]);
});

test("InvalidStrategyError names the rejected strategy", () => {
  const error = new InvalidStrategyError("frist");

  expect(error).toBeInstanceOf(RulixError);
  expect(error.code).toBe("INVALID_STRATEGY");
  expect(error.strategy).toBe("frist");
  expect(error.message).toContain("frist");
});

test("InvalidDateTimeError names the fact and not its value", () => {
  const error = new InvalidDateTimeError("person.birthDate");

  expect(error).toBeInstanceOf(RulixError);
  expect(error.code).toBe("INVALID_DATE_TIME");
  expect(error.path).toBe("person.birthDate");
  expect(error.message).toContain("person.birthDate");
});
