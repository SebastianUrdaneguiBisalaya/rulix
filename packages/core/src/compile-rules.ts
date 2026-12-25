import { InvalidRuleError, RulixError } from "@rulix/errors";

import { parseFactPath, resolveFactPath } from "./fact-path";
import type { OperatorLookup } from "./operators";
import { toJson } from "./to-json";
import type {
  ComparisonCondition,
  Condition,
  ConditionExplanation,
  Facts,
  Rule,
  RuleOutcome,
} from "./types";

/** Decides whether the facts meet a compiled condition. */
export type Predicate = (facts: Facts) => boolean;

/** Does the same as a predicate and records every condition that it evaluates. */
export type Explainer = (facts: Facts) => ConditionExplanation;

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

const CONDITION_KEYS = ["all", "any", "not", "fact"] as const;

const isName = (value: string): boolean => typeof value === "string" && value !== "";

const compileComparison = (
  condition: ComparisonCondition,
  { fail, getOperator }: Context,
): CompiledCondition => {
  const { fact, operator, value } = condition;

  if (!isName(fact)) {
    throw fail("`fact` must be a non-empty string");
  }
  if (!isName(operator)) {
    throw fail("`operator` must be a non-empty string");
  }
  if (value === undefined) {
    throw fail(`the comparison of "${fact}" has no \`value\``);
  }

  const segments = parseFactPath(fact);
  const compare = getOperator(operator);

  return {
    matches: (facts) => compare(resolveFactPath(facts, segments), value),
    explain: (facts) => {
      const read = resolveFactPath(facts, segments);
      const result = compare(read, value);
      const actual = toJson(read);
      const comparison = { fact, operator, value: toJson(value) ?? null, result };

      return actual === undefined ? comparison : { ...comparison, actual };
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
): { readonly settled: boolean; readonly explanations: readonly ConditionExplanation[] } => {
  const explanations: ConditionExplanation[] = [];

  for (const { explain } of conditions) {
    const explanation = explain(facts);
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
    throw fail("a condition needs exactly one of `all`, `any`, `not` or `fact`");
  }
  if ("all" in condition) {
    const nested = compileGroup(condition.all, context);
    const predicates = nested.map(({ matches }) => matches);
    return {
      matches: (facts) => !hasResult(predicates, facts, false),
      explain: (facts) => {
        const { settled, explanations } = explainUntil(nested, facts, false);
        return { result: !settled, all: explanations };
      },
    };
  }
  if ("any" in condition) {
    const nested = compileGroup(condition.any, context);
    const predicates = nested.map(({ matches }) => matches);
    return {
      matches: (facts) => hasResult(predicates, facts, true),
      explain: (facts) => {
        const { settled, explanations } = explainUntil(nested, facts, true);
        return { result: settled, any: explanations };
      },
    };
  }
  if ("not" in condition) {
    const nested = compileCondition(condition.not, context);
    return {
      matches: (facts) => !nested.matches(facts),
      explain: (facts) => {
        const explanation = nested.explain(facts);
        return { result: !explanation.result, not: explanation };
      },
    };
  }
  return compileComparison(condition, context);
};

const compileRule = (rule: Rule, context: Context): CompiledRule => {
  const { fail } = context;
  const { id, priority = 0, when, then } = rule;

  if (!isName(id)) {
    throw fail("`id` must be a non-empty string");
  }
  if (!Number.isFinite(priority)) {
    throw fail("`priority` must be a finite number");
  }
  if (!isObject(then) || !isName(then.type)) {
    throw fail("`then.type` must be a non-empty string");
  }

  try {
    return {
      priority,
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
