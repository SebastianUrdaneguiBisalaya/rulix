import { InvalidDateTimeError, InvalidRuleError, RulixError } from "@rulix/errors";

import { parseFactPath, resolveFactPath } from "./fact-path";
import { foldCase } from "./fold-case";
import { isList } from "./is-list";
import { TEMPORAL_ORDERS, LIST_OPERATORS, NEGATED_OPERATORS } from "./operators";
import type { Operator, OperatorLookup } from "./operators";
import { compareTemporal, parseTemporal } from "./temporal";
import type { Temporal } from "./temporal";
import { toJson } from "./to-json";
import type {
  ComparisonCondition,
  Condition,
  ConditionExplanation,
  EveryCondition,
  FactComparisonCondition,
  Facts,
  FactValue,
  ItemExplanation,
  Rule,
  RuleOutcome,
  SomeCondition,
} from "./types";

/** Decides whether the facts meet a compiled condition. */
export type Predicate = (facts: Facts) => boolean;

/**
 * Does the same as a predicate and records every condition that it evaluates, with the values read
 * from the facts when `withValues` is set.
 */
export type Explainer = (facts: Facts, withValues: boolean) => ConditionExplanation;

/**
 * A condition turned into functions. They are kept apart so that evaluating without an explanation
 * does no extra work.
 */
export interface CompiledCondition {
  readonly matches: Predicate;
  readonly explain: Explainer;
}

/** A rule that was checked and turned into functions. */
export interface CompiledRule {
  readonly priority: number;
  readonly group: string | undefined;
  readonly matches: Predicate;
  readonly explain: Explainer;
  readonly outcome: RuleOutcome;
}

type Fail = (reason: string) => InvalidRuleError;

/** What is needed to compile the conditions of one rule. */
interface Context {
  readonly fail: Fail;
  readonly getOperator: OperatorLookup;
}

// Rules usually come from JSON, so their shape is checked even though the types already describe it.
const isObject = (value: object): boolean =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const CONDITION_KEYS = ["all", "any", "not", "some", "every", "fact"] as const;

const isName = (value: string): boolean => typeof value === "string" && value !== "";

// A missing or `null` fact is left to the operator. Anything else has to be a date or a time.
const readTemporal = (value: FactValue, path: string): Temporal | undefined => {
  if (value === undefined || value === null) {
    return undefined;
  }

  const parsed = typeof value === "string" ? parseTemporal(value) : undefined;

  if (parsed === undefined) {
    throw new InvalidDateTimeError(path);
  }

  return parsed;
};

// The operator alone would only say that two values that cannot be compared do not match, so the
// engine compares them itself, reading each one once.
const compareChecked =
  (holds: (order: number) => boolean, path: string, expectedPath: string): Operator =>
  (actual, expected) => {
    const left = readTemporal(actual, path);
    const right = readTemporal(expected, expectedPath);

    if (left === undefined || right === undefined) {
      return false;
    }
    if (left.kind !== right.kind) {
      throw new InvalidDateTimeError(path);
    }

    return holds(compareTemporal(left, right));
  };

const compileComparison = (
  condition: ComparisonCondition | FactComparisonCondition,
  { fail, getOperator }: Context,
): CompiledCondition => {
  const { fact, operator, ignoreCase = false } = condition;

  if (!isName(fact)) {
    throw fail("`fact` must be a non-empty string");
  }
  if (!isName(operator)) {
    throw fail("`operator` must be a non-empty string");
  }
  if (typeof ignoreCase !== "boolean") {
    throw fail("`ignoreCase` must be a boolean");
  }
  if (Object.hasOwn(condition, "value") === Object.hasOwn(condition, "valueFrom")) {
    throw fail(`the comparison of "${fact}" needs either \`value\` or \`valueFrom\``);
  }

  const segments = parseFactPath(fact);
  const operation = getOperator(operator);
  const options = ignoreCase ? { ignoreCase } : {};
  const order = TEMPORAL_ORDERS.get(operator);
  const isTemporal = order !== undefined;

  if (isTemporal && ignoreCase) {
    throw fail(`the operator "${operator}" does not accept \`ignoreCase\``);
  }

  if ("valueFrom" in condition) {
    const { valueFrom } = condition;

    if (!isName(valueFrom)) {
      throw fail("`valueFrom` must be a non-empty string");
    }

    const otherSegments = parseFactPath(valueFrom);
    const compare = order === undefined ? operation : compareChecked(order, fact, valueFrom);
    const withoutOther = NEGATED_OPERATORS.has(operator);
    const holds = (actual: FactValue, other: FactValue): boolean => {
      const expected = toJson(ignoreCase ? foldCase(other) : other);

      if (expected === undefined) {
        return withoutOther;
      }

      return compare(ignoreCase ? foldCase(actual) : actual, expected);
    };

    return {
      matches: (facts) =>
        holds(resolveFactPath(facts, segments), resolveFactPath(facts, otherSegments)),
      explain: (facts, withValues) => {
        const other = resolveFactPath(facts, otherSegments);
        const read = resolveFactPath(facts, segments);
        const explanation = { fact, operator, valueFrom, ...options, result: holds(read, other) };

        if (!withValues) {
          return explanation;
        }

        const actual = toJson(read);
        const expected = toJson(other);

        return {
          ...explanation,
          ...(actual === undefined ? {} : { actual }),
          ...(expected === undefined ? {} : { expected }),
        };
      },
    };
  }

  const { value } = condition;

  if (value === undefined) {
    throw fail(`the comparison of "${fact}" has no \`value\``);
  }
  if (LIST_OPERATORS.has(operator) && !isList(value)) {
    throw fail(`the operator "${operator}" needs a list as its \`value\``);
  }
  if (isTemporal && (typeof value !== "string" || parseTemporal(value) === undefined)) {
    throw fail(`the operator "${operator}" needs a date or a time as its \`value\``);
  }

  const expected = ignoreCase ? (toJson(foldCase(value)) ?? null) : value;
  const compare = order === undefined ? operation : compareChecked(order, fact, fact);
  const matches: Predicate = ignoreCase
    ? (facts) => compare(foldCase(resolveFactPath(facts, segments)), expected)
    : (facts) => compare(resolveFactPath(facts, segments), expected);

  return {
    matches,
    explain: (facts, withValues) => {
      const read = resolveFactPath(facts, segments);
      // A copy, so that changing an explanation does not change the rule. Text and numbers need none.
      const written = typeof value === "object" ? (toJson(value) ?? null) : value;
      const result = compare(ignoreCase ? foldCase(read) : read, expected);
      const actual = withValues ? toJson(read) : undefined;

      // Each shape is written out, because spreading objects here was a large part of the cost.
      if (actual === undefined) {
        return ignoreCase
          ? { fact, operator, value: written, ignoreCase, result }
          : { fact, operator, value: written, result };
      }

      return ignoreCase
        ? { fact, operator, value: written, ignoreCase, result, actual }
        : { fact, operator, value: written, result, actual };
    },
  };
};

const isFacts = (value: FactValue): value is Facts =>
  typeof value === "object" && value !== null && !isList(value);

// Explains items until one has the result that settles the list.
const explainItems = (
  list: readonly FactValue[],
  nested: CompiledCondition,
  settling: boolean,
  withValues: boolean,
): { readonly settled: boolean; readonly items: readonly ItemExplanation[] } => {
  const items: ItemExplanation[] = [];

  for (const [index, item] of list.entries()) {
    if (isFacts(item)) {
      const condition = nested.explain(item, withValues);
      items.push({ index, condition });

      if (condition.result === settling) {
        return { settled: true, items };
      }
    } else if (!settling) {
      // An item without fields cannot meet the condition of `every`.
      return { settled: true, items };
    }
  }

  return { settled: false, items };
};

const compileSome = ({ some, where }: SomeCondition, context: Context): CompiledCondition => {
  if (!isName(some)) {
    throw context.fail("`some` must be a non-empty string");
  }

  const segments = parseFactPath(some);
  const nested = compileCondition(where, context);

  return {
    matches: (facts) => {
      const list = resolveFactPath(facts, segments);

      if (isList(list)) {
        for (const item of list) {
          if (isFacts(item) && nested.matches(item)) {
            return true;
          }
        }
      }

      return false;
    },
    explain: (facts, withValues) => {
      const list = resolveFactPath(facts, segments);
      const { settled, items } = explainItems(isList(list) ? list : [], nested, true, withValues);

      return { result: settled, some, items };
    },
  };
};

const compileEvery = ({ every, where }: EveryCondition, context: Context): CompiledCondition => {
  if (!isName(every)) {
    throw context.fail("`every` must be a non-empty string");
  }

  const segments = parseFactPath(every);
  const nested = compileCondition(where, context);

  return {
    matches: (facts) => {
      const list = resolveFactPath(facts, segments);

      if (!isList(list) || list.length === 0) {
        return false;
      }
      for (const item of list) {
        if (!isFacts(item) || !nested.matches(item)) {
          return false;
        }
      }

      return true;
    },
    explain: (facts, withValues) => {
      const list = resolveFactPath(facts, segments);
      const found = isList(list) ? list : [];
      const { settled, items } = explainItems(found, nested, false, withValues);

      return { result: found.length > 0 && !settled, every, items };
    },
  };
};

const compileGroup = (
  conditions: readonly Condition[],
  context: Context,
): readonly CompiledCondition[] => {
  const list: object = conditions;

  if (!Array.isArray(list)) {
    throw context.fail("`all` and `any` must be arrays");
  }

  return conditions.map((condition) => compileCondition(condition, context));
};

// A plain loop, because `every` and `some` need a new callback in every evaluation.
const hasResult = (predicates: readonly Predicate[], facts: Facts, result: boolean): boolean => {
  for (const matches of predicates) {
    if (matches(facts) === result) {
      return true;
    }
  }

  return false;
};

// Explains conditions until one has the result that settles the group.
const explainUntil = (
  conditions: readonly CompiledCondition[],
  facts: Facts,
  settling: boolean,
  withValues: boolean,
): { readonly settled: boolean; readonly explanations: readonly ConditionExplanation[] } => {
  const explanations: ConditionExplanation[] = [];

  for (const { explain } of conditions) {
    const explanation = explain(facts, withValues);
    explanations.push(explanation);

    if (explanation.result === settling) {
      return { settled: true, explanations };
    }
  }

  return { settled: false, explanations };
};

const compileCondition = (condition: Condition, context: Context): CompiledCondition => {
  const { fail } = context;

  if (!isObject(condition)) {
    throw fail("a condition must be an object");
  }

  let kinds = 0;

  for (const key of CONDITION_KEYS) {
    if (Object.hasOwn(condition, key)) {
      kinds += 1;
    }
  }

  if (kinds !== 1) {
    throw fail("a condition needs exactly one of `all`, `any`, `not`, `some`, `every` or `fact`");
  }
  if ("all" in condition) {
    const nested = compileGroup(condition.all, context);
    const predicates = nested.map(({ matches }) => matches);
    return {
      matches: (facts) => !hasResult(predicates, facts, false),
      explain: (facts, withValues) => {
        const { settled, explanations } = explainUntil(nested, facts, false, withValues);
        return { result: !settled, all: explanations };
      },
    };
  }
  if ("any" in condition) {
    const nested = compileGroup(condition.any, context);
    const predicates = nested.map(({ matches }) => matches);
    return {
      matches: (facts) => hasResult(predicates, facts, true),
      explain: (facts, withValues) => {
        const { settled, explanations } = explainUntil(nested, facts, true, withValues);
        return { result: settled, any: explanations };
      },
    };
  }
  if ("not" in condition) {
    const nested = compileCondition(condition.not, context);
    return {
      matches: (facts) => !nested.matches(facts),
      explain: (facts, withValues) => {
        const explanation = nested.explain(facts, withValues);
        return { result: !explanation.result, not: explanation };
      },
    };
  }
  if ("some" in condition) {
    return compileSome(condition, context);
  }
  if ("every" in condition) {
    return compileEvery(condition, context);
  }
  return compileComparison(condition, context);
};

const compileRule = (rule: Rule, context: Context): CompiledRule => {
  const { fail } = context;
  const { id, priority = 0, group, when, then } = rule;

  if (!isName(id)) {
    throw fail("`id` must be a non-empty string");
  }
  if (!Number.isFinite(priority)) {
    throw fail("`priority` must be a finite number");
  }
  if (group !== undefined && !isName(group)) {
    throw fail("`group` must be a non-empty string");
  }
  if (!isObject(then) || !isName(then.type)) {
    throw fail("`then.type` must be a non-empty string");
  }

  try {
    return {
      priority,
      group,
      ...compileCondition(when, context),
      outcome: { ...then, ruleId: id },
    };
  } catch (error) {
    // Failures of paths and operators do not know which rule they come from.
    if (error instanceof RulixError && !(error instanceof InvalidRuleError)) {
      throw new InvalidRuleError({ ruleId: id, reason: error.message, cause: error });
    }
    throw error;
  }
};

/**
 * Checks every rule and turns it into functions, keeping the given order. Every nested condition is
 * checked, including those that an evaluation could skip.
 *
 * @throws {InvalidRuleError} When a rule is malformed, repeats an identifier, or uses a path or an
 * operator that is not valid. A rule without a usable identifier is identified by its position.
 */
export const compileRules = (
  rules: readonly Rule[],
  getOperator: OperatorLookup,
): readonly CompiledRule[] => {
  const ids = new Set<string>();

  return rules.map((rule, index) => {
    const ruleId = isName(rule?.id) ? rule.id : `#${index}`;
    const fail: Fail = (reason) => new InvalidRuleError({ ruleId, reason });

    if (!isObject(rule)) {
      throw fail("a rule must be an object");
    }
    if (ids.has(rule.id)) {
      throw fail("another rule has the same `id`");
    }
    ids.add(rule.id);

    return compileRule(rule, { fail, getOperator });
  });
};
