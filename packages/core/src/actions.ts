import { ActionFailedError } from "@rulix/errors";

import type { Facts, RuleOutcome } from "./types";

/**
 * What your application does when a rule matches. It receives the outcome of the rule and the facts
 * that were evaluated, which it must not mutate. It may be asynchronous. Its result is ignored.
 *
 * @example
 * ```ts
 * const assign: Action = async (outcome, facts) => {
 *   await tickets.assign(facts, outcome.params);
 * };
 * ```
 */
export type Action = (outcome: RuleOutcome, facts: Facts) => void | Promise<void>;

/** Runs the actions of the outcomes. */
export type ActionRunner = (outcomes: readonly RuleOutcome[], facts: Facts) => Promise<void>;

/**
 * Links actions to outcomes: an outcome runs the action named as its `type`. The actions are copied,
 * so later changes to the object do not affect the runner.
 */
export const createActionRunner = (
  actions: Readonly<Record<string, Action>> = {},
): ActionRunner => {
  // A map, so that types such as `toString` are not found on a prototype.
  const byName: ReadonlyMap<string, Action> = new Map(Object.entries(actions));

  const runOne = async (outcome: RuleOutcome, facts: Facts): Promise<void> => {
    const action = byName.get(outcome.type);

    if (action === undefined) {
      return;
    }

    try {
      await action(outcome, facts);
    } catch (error) {
      throw new ActionFailedError({
        ruleId: outcome.ruleId,
        action: outcome.type,
        cause: error instanceof Error ? error : new Error(String(error)),
      });
    }
  };

  // Each action waits for the previous one, and a failure skips the rest of the chain.
  return (outcomes, facts) =>
    outcomes.reduce<Promise<void>>(async (previous, outcome) => {
      await previous;
      await runOne(outcome, facts);
    }, Promise.resolve());
};
