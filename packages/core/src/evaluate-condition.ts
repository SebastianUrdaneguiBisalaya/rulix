import { readFact } from "./fact-path";
import { getOperator } from "./operators";
import type { Condition, Facts } from "./types";

/**
 * Decides whether the facts meet a condition. Groups stop at the first condition that settles their
 * result, so the ones after it are not evaluated.
 */
export const evaluateCondition = (condition: Condition, facts: Facts): boolean => {
  if ("all" in condition) {
    return condition.all.every((nested) => evaluateCondition(nested, facts));
  }
  if ("any" in condition) {
    return condition.any.some((nested) => evaluateCondition(nested, facts));
  }
  if ("not" in condition) {
    return !evaluateCondition(condition.not, facts);
  }
  return getOperator(condition.operator)(readFact(facts, condition.fact), condition.value);
};
