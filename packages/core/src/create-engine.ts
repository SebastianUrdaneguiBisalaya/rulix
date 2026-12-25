import { InvalidStrategyError } from "@rulix/errors";

import { createActionRunner } from "./actions";
import type { Action } from "./actions";
import { compileRules } from "./compile-rules";
import type { CompiledRule } from "./compile-rules";
import { createOperatorLookup } from "./operators";
import type { Operator } from "./operators";
import type {
  EvaluationResult,
  ExplainedResult,
  Facts,
  Rule,
  RuleExplanation,
  RuleOutcome,
} from "./types";

/**
 * How many matching rules an evaluation returns.
 *
 * - `all`: every rule that matches.
 * - `first`: only the first one, without evaluating the rules after it.
 */
export type Strategy = "all" | "first";

/** Configuration of an engine. */
export interface EngineOptions {
  /** Rules that the engine evaluates. */
  readonly rules: readonly Rule[];
  /** Defaults to `all`. */
  readonly strategy?: Strategy;
  /**
   * Custom operators that rules can use by name, next to the built-in ones. A name cannot be one of
   * the names in `BuiltInOperator`. An error thrown by an operator reaches the caller of `evaluate` as is.
   */
  readonly operators?: Readonly<Record<string, Operator>>;
  /**
   * Actions that {@link Engine.run} runs. An outcome runs the action named as its `type`; an outcome
   * without one is only returned. Unless the options below say otherwise, every action must be named
   * after the outcome type of some rule, and a rule may have a type without an action.
   */
  readonly actions?: Readonly<Record<string, Action>>;
  /**
   * Accept actions that no rule uses, for example when several engines share the same actions or the
   * rules come from storage. Defaults to `false`, which catches a misspelled action name.
   */
  readonly allowUnusedActions?: boolean;
  /**
   * Reject a rule whose outcome type has no action, which catches a misspelled type. Set it when
   * every outcome is meant to run an action. Defaults to `false`.
   */
  readonly requireActions?: boolean;
}

/** Options of {@link Engine.run}. */
export interface RunOptions {
  /**
   * Rules whose actions are not run, although their outcomes are returned. To retry after an
   * `ActionFailedError`, pass its `completedRuleIds`.
   */
  readonly skipRuleIds?: readonly string[];
}

/** Options of {@link Engine.explain}. */
export interface ExplainOptions {
  /**
   * Leave out the values read from the facts, `actual` and `expected`, for example to store an
   * explanation without personal data. The `value` written in each rule is kept. Defaults to
   * `false`.
   */
  readonly omitFactValues?: boolean;
}

/** A set of rules ready to be evaluated. */
export interface Engine {
  /**
   * Evaluates the rules against the facts, in a single pass: an outcome never changes the facts that
   * the following rules see.
   *
   * Rules with a higher priority are evaluated first. Rules with the same priority are evaluated in
   * the order they were given. Of the rules with the same `group`, only the first match counts. The
   * facts are not mutated. No action is run.
   */
  readonly evaluate: (facts: Facts) => EvaluationResult;
  /**
   * Evaluates the rules and then runs the actions of the matching ones, one at a time, in the order
   * of the outcomes. Actions cannot change which rules match.
   *
   * @returns The same result as `evaluate`, once every action has finished.
   *
   * The promise is rejected with `ActionFailedError` when an action fails. The actions after it are
   * not run, and what the previous ones did is not undone. It is rejected with the error of
   * `evaluate` when the evaluation fails, and then no action is run.
   *
   * @example
   * ```ts
   * try {
   *   await engine.run(facts);
   * } catch (error) {
   *   if (error instanceof ActionFailedError) {
   *     // Later, continue with the action that failed.
   *     await engine.run(facts, { skipRuleIds: error.completedRuleIds });
   *   }
   * }
   * ```
   */
  readonly run: (facts: Facts, options?: RunOptions) => Promise<EvaluationResult>;
  /**
   * Evaluates like `evaluate` and also says why each rule matched or not. Only what was evaluated is
   * explained: a group stops as soon as its result is known, and the `first` strategy stops at the
   * first match. The result survives `JSON.stringify` and `JSON.parse`. No action is run.
   *
   * The explanation has the values read from the facts unless `omitFactValues` is set.
   */
  readonly explain: (facts: Facts, options?: ExplainOptions) => ExplainedResult;
}

// Configuration can come from untyped code, where any text could arrive as the strategy.
const STRATEGIES: ReadonlySet<string> = new Set<Strategy>(["all", "first"]);

// A caller that changes a returned outcome must not change the next evaluations.
const copyOutcome = (outcome: RuleOutcome): RuleOutcome => ({ ...outcome });

const explainRules = (
  rules: readonly CompiledRule[],
  strategy: Strategy,
  facts: Facts,
  withValues: boolean,
): ExplainedResult => {
  const outcomes: RuleOutcome[] = [];
  const explanation: RuleExplanation[] = [];
  const settledGroups = new Set<string>();

  for (const { explain, group, outcome } of rules) {
    if (group !== undefined && settledGroups.has(group)) {
      continue;
    }

    const condition = explain(facts, withValues);
    explanation.push({ ruleId: outcome.ruleId, matched: condition.result, condition });

    if (condition.result) {
      outcomes.push(copyOutcome(outcome));

      if (group !== undefined) {
        settledGroups.add(group);
      }
      if (strategy === "first") {
        break;
      }
    }
  }

  return { outcomes, explanation };
};

/**
 * Creates an engine. The rules are checked and compiled here, once, so later changes to the array or
 * to a rule's condition paths and operators do not affect the engine.
 *
 * @throws {InvalidStrategyError} When the strategy is neither `all` nor `first`.
 * @throws {InvalidRuleError} When a rule cannot be used, or has no action and `requireActions` is set.
 * @throws {OperatorConflictError} When a custom operator has the name of a built-in one.
 * @throws {UnusedActionError} When no rule has an outcome with the name of an action, unless
 * `allowUnusedActions` is set.
 *
 * @example
 * ```ts
 * const engine = createEngine({
 *   rules: [
 *     {
 *       id: "ten-percent-off",
 *       when: { fact: "cart.total", operator: "greaterThanOrEqual", value: 100 },
 *       then: { type: "discount", params: { percent: 10 } },
 *     },
 *   ],
 * });
 *
 * engine.evaluate({ cart: { total: 120 } }).outcomes;
 * // [{ ruleId: "ten-percent-off", type: "discount", params: { percent: 10 } }]
 * ```
 */
export const createEngine = ({
  rules,
  strategy = "all",
  operators,
  actions,
  allowUnusedActions = false,
  requireActions = false,
}: EngineOptions): Engine => {
  if (!STRATEGIES.has(strategy)) {
    throw new InvalidStrategyError(strategy);
  }

  const compiled = [...compileRules(rules, createOperatorLookup(operators))];
  // `sort` is stable, so rules with the same priority keep their order.
  compiled.sort((left, right) => right.priority - left.priority);

  const runActions = createActionRunner(
    compiled.map(({ outcome }) => outcome),
    { allowUnusedActions, requireActions },
    actions,
  );

  const evaluate = (facts: Facts): EvaluationResult => {
    if (strategy === "first") {
      const match = compiled.find(({ matches }) => matches(facts));
      return { outcomes: match === undefined ? [] : [copyOutcome(match.outcome)] };
    }

    const outcomes: RuleOutcome[] = [];

    // Created only when a group matches, so that rules without groups pay nothing for it.
    let settledGroups: Set<string> | undefined;

    for (const { matches, group, outcome } of compiled) {
      if ((group === undefined || settledGroups?.has(group) !== true) && matches(facts)) {
        outcomes.push(copyOutcome(outcome));

        if (group !== undefined) {
          settledGroups ??= new Set();
          settledGroups.add(group);
        }
      }
    }

    return { outcomes };
  };

  return {
    evaluate,
    explain: (facts, { omitFactValues = false } = {}) =>
      explainRules(compiled, strategy, facts, !omitFactValues),
    run: async (facts, { skipRuleIds = [] } = {}) => {
      const result = evaluate(facts);
      await runActions(result.outcomes, facts, skipRuleIds);
      return result;
    },
  };
};
