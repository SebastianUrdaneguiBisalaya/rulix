import { compileRules } from "./compile-rules";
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
export const createEngine = ({ rules, strategy = "all" }: EngineOptions): Engine => {
  const compiled = [...compileRules(rules)];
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
