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
 * A missing fact value does not match, and neither does a value of a type that the operator does not
 * support. `notEqual`, `notIn` and `notContains` are the exact opposite of `equal`, `in` and
 * `contains`, so they do match in those cases. Nothing is converted: the number `1` and the string
 * `"1"` are different values. Text is case-sensitive unless the condition sets `ignoreCase`.
 *
 * - `exists`: whether the fact is present, with `value: true`, or absent, with `value: false`. A
 *   `null` fact counts as absent.
 * - `equal`, `notEqual`: compare by content, including arrays and objects.
 * - `greaterThan`, `greaterThanOrEqual`, `lessThan`, `lessThanOrEqual`: compare two numbers, or two
 *   strings by their UTF-16 code units, which orders ISO 8601 dates of the same format.
 * - `dateBefore`, `dateOnOrBefore`, `dateAfter`, `dateOnOrAfter`: compare two calendar dates written
 *   as `YYYY-MM-DD`. A rule with another `value` is rejected when the engine is created, and a fact
 *   written in another way raises `InvalidDateError` when it is compared. A missing or `null` fact
 *   does not match.
 * - `in`, `notIn`: whether the fact is one of the items of `value`, which must be an array.
 * - `contains`, `notContains`: whether an array fact has `value` as an item, or a text fact has the
 *   text `value` inside it.
 * - `containsWord`: whether a text fact has the word or phrase `value` as whole words, so `down` is
 *   not found in `download`. Letters, numbers and `_` form words in any alphabet. It does not fit
 *   languages that are written without spaces between words.
 * - `startsWith`, `endsWith`: whether a text fact starts or ends with the text `value`.
 */
export type BuiltInOperator =
  | "exists"
  | "equal"
  | "notEqual"
  | "greaterThan"
  | "greaterThanOrEqual"
  | "lessThan"
  | "lessThanOrEqual"
  | "dateBefore"
  | "dateOnOrBefore"
  | "dateAfter"
  | "dateOnOrAfter"
  | "in"
  | "notIn"
  | "contains"
  | "notContains"
  | "containsWord"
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

const isOneOf = (actual: FactValue, expected: JsonValue): boolean =>
  isList(expected) && expected.some((item) => isEqual(actual, item));

const includes = (actual: FactValue, expected: JsonValue): boolean => {
  if (typeof actual === "string") {
    return typeof expected === "string" && actual.includes(expected);
  }
  return isList(actual) && actual.some((item) => isEqual(item, expected));
};

const ENDS_IN_WORD = /[\p{L}\p{N}\p{M}_]$/u;
const STARTS_IN_WORD = /^[\p{L}\p{N}\p{M}_]/u;

const hasWord = (actual: string, word: string): boolean => {
  if (word === "") {
    return false;
  }

  for (let start = actual.indexOf(word); start !== -1; start = actual.indexOf(word, start + 1)) {
    const end = start + word.length;

    // Two code units, because some letters take both.
    if (
      !ENDS_IN_WORD.test(actual.slice(Math.max(0, start - 2), start)) &&
      !STARTS_IN_WORD.test(actual.slice(end, end + 2))
    ) {
      return true;
    }
  }

  return false;
};

const builtInOperators: Readonly<Record<BuiltInOperator, Operator>> = {
  exists: (actual, expected) => (actual !== undefined && actual !== null) === expected,
  equal: (actual, expected) => isEqual(actual, expected),
  notEqual: (actual, expected) => !isEqual(actual, expected),
  greaterThan: ordering((actual, expected) => actual > expected),
  greaterThanOrEqual: ordering((actual, expected) => actual >= expected),
  lessThan: ordering((actual, expected) => actual < expected),
  lessThanOrEqual: ordering((actual, expected) => actual <= expected),
  dateBefore: text((actual, expected) => actual < expected),
  dateOnOrBefore: text((actual, expected) => actual <= expected),
  dateAfter: text((actual, expected) => actual > expected),
  dateOnOrAfter: text((actual, expected) => actual >= expected),
  in: (actual, expected) => isOneOf(actual, expected),
  notIn: (actual, expected) => !isOneOf(actual, expected),
  contains: (actual, expected) => includes(actual, expected),
  notContains: (actual, expected) => !includes(actual, expected),
  containsWord: text(hasWord),
  startsWith: text((actual, expected) => actual.startsWith(expected)),
  endsWith: text((actual, expected) => actual.endsWith(expected)),
};

/** Operators that hold when there is nothing to compare with. */
export const NEGATED_OPERATORS: ReadonlySet<string> = new Set<BuiltInOperator>([
  "notEqual",
  "notIn",
  "notContains",
]);

/** Operators that only compare dates written as `YYYY-MM-DD`. */
export const DATE_OPERATORS: ReadonlySet<string> = new Set<BuiltInOperator>([
  "dateBefore",
  "dateOnOrBefore",
  "dateAfter",
  "dateOnOrAfter",
]);

/** Operators whose expected value must be a list. */
export const LIST_OPERATORS: ReadonlySet<string> = new Set<BuiltInOperator>(["in", "notIn"]);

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
