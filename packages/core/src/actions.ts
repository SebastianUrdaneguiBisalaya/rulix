import { ActionFailedError, InvalidRuleError, UnusedActionError } from "@rulix/errors";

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

/** Runs the actions of the outcomes, except those of the rules in `skipRuleIds`. */
export type ActionRunner = (
  outcomes: readonly RuleOutcome[],
  facts: Facts,
  skipRuleIds: readonly string[],
) => Promise<void>;

/** How strictly the names of the actions must agree with the outcome types of the rules. */
export interface ActionChecks {
  readonly allowUnusedActions: boolean;
  readonly requireActions: boolean;
}

/**
 * Links actions to outcomes: an outcome runs the action named as its `type`. The actions are copied,
 * so later changes to the object do not affect the runner.
 *
 * @throws {UnusedActionError} When an action is named after none of the outcome types, which is how a
 * misspelled action shows, unless unused actions are allowed.
 * @throws {InvalidRuleError} When actions are required and an outcome type has none, which is how a
 * misspelled type shows.
 */
export const createActionRunner = (
  ruleOutcomes: readonly RuleOutcome[],
  checks: ActionChecks,
  actions: Readonly<Record<string, Action>> = {},
): ActionRunner => {
  // A map, so that types such as `toString` are not found on a prototype.
  const byName: ReadonlyMap<string, Action> = new Map(Object.entries(actions));

  // Rules first: a misspelled type also leaves its action unused, and the rule is what to fix.
  if (checks.requireActions) {
    for (const { ruleId, type } of ruleOutcomes) {
      if (!byName.has(type)) {
        throw new InvalidRuleError({ ruleId, reason: `no action is named "${type}"` });
      }
    }
  }

  if (!checks.allowUnusedActions) {
    const types = new Set(ruleOutcomes.map(({ type }) => type));

    for (const name of byName.keys()) {
      if (!types.has(name)) {
        throw new UnusedActionError(name);
      }
    }
  }

  const runOne = async (
    outcome: RuleOutcome,
    facts: Facts,
    completed: ReadonlySet<string>,
  ): Promise<void> => {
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
        completedRuleIds: [...completed],
        cause: error instanceof Error ? error : new Error(String(error)),
      });
    }
  };

  // Each action waits for the previous one, and a failure skips the rest of the chain.
  return async (outcomes, facts, skipRuleIds) => {
    // The skipped rules were completed before, so a second failure still reports them.
    const completed = new Set(skipRuleIds);

    await outcomes.reduce<Promise<void>>(async (previous, outcome) => {
      await previous;

      if (!completed.has(outcome.ruleId)) {
        await runOne(outcome, facts, completed);
        completed.add(outcome.ruleId);
      }
    }, Promise.resolve());
  };
};
