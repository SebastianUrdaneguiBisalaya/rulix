import { OperatorConflictError, UnknownOperatorError } from "@rulix/errors";

import { isEqual } from "./equality";
import { isList } from "./is-list";
import type { FactValue, JsonValue } from "./types";

/**
 * Decides whether a comparison holds. It must be deterministic and must not mutate its arguments.
 *
 * `actual` is the value read from the facts, or `undefined` when it is missing. `expected` is the
 * `value` written in the rule.
 *
 * @example
 * ```ts
 * const isMultipleOf: Operator = (actual, expected) =>
 *   typeof actual === "number" && typeof expected === "number" && actual % expected === 0;
 * ```
 */
export type Operator = (actual: FactValue, expected: JsonValue) => boolean;

/**
 * Name of an operator that rules can use without registering it. Custom operators cannot reuse it.
 *
 * A missing fact value never matches, not even with the negated operators `notEqual`, `notIn` and
 * `notContains`. Values of a type that an operator does not support do not match either. Nothing is
 * converted: the number `1` and the string `"1"` are different values. Text is case-sensitive.
 *
 * - `equal`, `notEqual`: compare by content, including arrays and objects.
 * - `greaterThan`, `greaterThanOrEqual`, `lessThan`, `lessThanOrEqual`: compare two numbers, or two
 *   strings by their UTF-16 code units, which orders ISO 8601 dates of the same format.
 * - `in`, `notIn`: whether the fact is one of the items of `value`, which must be an array.
 * - `contains`, `notContains`: whether an array fact has `value` as an item, or a text fact has the
 *   text `value` inside it.
 * - `startsWith`, `endsWith`: whether a text fact starts or ends with the text `value`.
 */
export type BuiltInOperator =
  | "equal"
  | "notEqual"
  | "greaterThan"
  | "greaterThanOrEqual"
  | "lessThan"
  | "lessThanOrEqual"
  | "in"
  | "notIn"
  | "contains"
  | "notContains"
  | "startsWith"
  | "endsWith";

const ordering =
  (holds: <Value extends number | string>(actual: Value, expected: Value) => boolean): Operator =>
  (actual, expected) => {
    if (typeof actual === "number" && typeof expected === "number") {
      return holds(actual, expected);
    }
    if (typeof actual === "string" && typeof expected === "string") {
      return holds(actual, expected);
    }
    return false;
  };

const text =
  (holds: (actual: string, expected: string) => boolean): Operator =>
  (actual, expected) =>
    typeof actual === "string" && typeof expected === "string" && holds(actual, expected);

// `undefined` means that the values cannot be searched, so neither the operator nor its negation
// can hold.
const isOneOf = (actual: FactValue, expected: JsonValue): boolean | undefined =>
  actual === undefined || !isList(expected)
    ? undefined
    : expected.some((item) => isEqual(actual, item));

const includes = (actual: FactValue, expected: JsonValue): boolean | undefined => {
  if (typeof actual === "string") {
    return typeof expected === "string" ? actual.includes(expected) : undefined;
  }
  return isList(actual) ? actual.some((item) => isEqual(item, expected)) : undefined;
};

const builtInOperators: Readonly<Record<BuiltInOperator, Operator>> = {
  equal: (actual, expected) => isEqual(actual, expected),
  notEqual: (actual, expected) => actual !== undefined && !isEqual(actual, expected),
  greaterThan: ordering((actual, expected) => actual > expected),
  greaterThanOrEqual: ordering((actual, expected) => actual >= expected),
  lessThan: ordering((actual, expected) => actual < expected),
  lessThanOrEqual: ordering((actual, expected) => actual <= expected),
  in: (actual, expected) => isOneOf(actual, expected) === true,
  notIn: (actual, expected) => isOneOf(actual, expected) === false,
  contains: (actual, expected) => includes(actual, expected) === true,
  notContains: (actual, expected) => includes(actual, expected) === false,
  startsWith: text((actual, expected) => actual.startsWith(expected)),
  endsWith: text((actual, expected) => actual.endsWith(expected)),
};

/** Finds an operator by the name used in a rule. */
export type OperatorLookup = (name: string) => Operator;

/**
 * Joins the built-in operators with the custom ones. The custom operators are copied, so later
 * changes to the object do not affect the lookup.
 *
 * The lookup throws `UnknownOperatorError` when no operator has the name.
 *
 * @throws {OperatorConflictError} When a custom operator has the name of a built-in one.
 */
export const createOperatorLookup = (
  custom: Readonly<Record<string, Operator>> = {},
): OperatorLookup => {
  // A map, so that names such as `toString` are not found on a prototype.
  const operators = new Map<string, Operator>(Object.entries(builtInOperators));

  for (const [name, operator] of Object.entries(custom)) {
    if (operators.has(name)) {
      throw new OperatorConflictError(name);
    }
    operators.set(name, operator);
  }

  return (name) => {
    const operator = operators.get(name);

    if (operator === undefined) {
      throw new UnknownOperatorError(name);
    }

    return operator;
  };
};
