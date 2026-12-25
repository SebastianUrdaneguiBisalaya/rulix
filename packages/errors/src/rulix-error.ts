/**
 * Stable, machine-readable identifier of a failure.
 *
 * - `INVALID_RULE`: the engine cannot use a rule.
 * - `INVALID_FACT_PATH`: the path of a fact is malformed or not allowed.
 * - `UNKNOWN_OPERATOR`: a condition uses an operator that does not exist.
 * - `OPERATOR_CONFLICT`: a custom operator has the name of a built-in one.
 * - `UNUSED_ACTION`: an action has a name that no rule uses as its outcome type.
 * - `INVALID_STRATEGY`: the engine was given a strategy that does not exist.
 * - `INVALID_DATE_TIME`: a date or time operator read a fact that it cannot compare.
 * - `ACTION_FAILED`: a custom action threw an error.
 * - `RULES_VALIDATION_FAILED`: rules do not match the expected schema.
 * - `FACTS_VALIDATION_FAILED`: facts do not match the user's schema.
 */
export type RulixErrorCode =
  | "INVALID_RULE"
  | "INVALID_FACT_PATH"
  | "UNKNOWN_OPERATOR"
  | "OPERATOR_CONFLICT"
  | "UNUSED_ACTION"
  | "INVALID_STRATEGY"
  | "INVALID_DATE_TIME"
  | "ACTION_FAILED"
  | "RULES_VALIDATION_FAILED"
  | "FACTS_VALIDATION_FAILED";

/** Options accepted by {@link RulixError}. */
export interface RulixErrorOptions {
  /** Stable, machine-readable identifier of the failure. */
  readonly code: RulixErrorCode;
  /** Original error that caused this one. */
  readonly cause?: Error | undefined;
}

/**
 * Base error for every failure raised by a Rulix package.
 *
 * @example
 * ```ts
 * try {
 *   run();
 * } catch (error) {
 *   if (error instanceof RulixError) {
 *     console.error(error.code, error.message);
 *   }
 * }
 * ```
 */
export class RulixError extends Error {
  override readonly name: string = "RulixError";

  /** Stable, machine-readable identifier of the failure. */
  readonly code: RulixErrorCode;

  constructor(message: string, options: RulixErrorOptions) {
    super(message, options.cause === undefined ? undefined : { cause: options.cause });
    this.code = options.code;
  }
}
