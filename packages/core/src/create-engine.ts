import { compileRules } from "./compile-rules";
import { createOperatorLookup } from "./operators";
import type { Operator } from "./operators";
import type { EvaluationResult, Facts, Rule, RuleOutcome } from "./types";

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
}

/** A set of rules ready to be evaluated. */
export interface Engine {
  /**
   * Evaluates the rules against the facts, in a single pass: an outcome never changes the facts that
   * the following rules see.
   *
   * Rules with a higher priority are evaluated first. Rules with the same priority are evaluated in
   * the order they were given. The facts are not mutated.
   */
  readonly evaluate: (facts: Facts) => EvaluationResult;
}

// A caller that changes a returned outcome must not change the next evaluations.
const copyOutcome = (outcome: RuleOutcome): RuleOutcome => ({ ...outcome });

/**
 * Creates an engine. The rules are checked and compiled here, once, so later changes to the array or
 * to a rule's condition paths and operators do not affect the engine.
 *
 * @throws {InvalidRuleError} When a rule cannot be used.
 * @throws {OperatorConflictError} When a custom operator has the name of a built-in one.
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
export const createEngine = ({ rules, strategy = "all", operators }: EngineOptions): Engine => {
  const compiled = [...compileRules(rules, createOperatorLookup(operators))];
  // `sort` is stable, so rules with the same priority keep their order.
  compiled.sort((left, right) => right.priority - left.priority);

  return {
    evaluate: (facts) => {
      if (strategy === "first") {
        const match = compiled.find(({ matches }) => matches(facts));
        return { outcomes: match === undefined ? [] : [copyOutcome(match.outcome)] };
      }

      return {
        outcomes: compiled
          .filter(({ matches }) => matches(facts))
          .map(({ outcome }) => copyOutcome(outcome)),
      };
    },
  };
};
