import { RulixError } from "./rulix-error";

/** Details of an {@link InvalidRuleError}. */
export interface InvalidRuleDetails {
  /** Identifier of the rule. */
  readonly ruleId: string;
  /** Why the engine cannot use the rule. */
  readonly reason: string;
  /** Error found while preparing the rule. */
  readonly cause?: Error | undefined;
}

/** Raised when the engine cannot use a rule. */
export class InvalidRuleError extends RulixError {
  override readonly name: string = "InvalidRuleError";

  /** Identifier of the rule. */
  readonly ruleId: string;

  constructor({ ruleId, reason, cause }: InvalidRuleDetails) {
    super(`Rule "${ruleId}" is invalid: ${reason}`, { code: "INVALID_RULE", cause });
    this.ruleId = ruleId;
  }
}

/** Details of an {@link InvalidFactPathError}. */
export interface InvalidFactPathDetails {
  /** The rejected path. */
  readonly path: string;
  /** Why the path was rejected. */
  readonly reason: string;
}

/** Raised when the path of a fact is malformed or not allowed. */
export class InvalidFactPathError extends RulixError {
  override readonly name: string = "InvalidFactPathError";

  /** The rejected path. */
  readonly path: string;

  constructor({ path, reason }: InvalidFactPathDetails) {
    super(`Fact path "${path}" is invalid: ${reason}`, { code: "INVALID_FACT_PATH" });
    this.path = path;
  }
}

/** Raised when a condition uses an operator that does not exist. */
export class UnknownOperatorError extends RulixError {
  override readonly name: string = "UnknownOperatorError";

  /** Name of the missing operator. */
  readonly operator: string;

  constructor(operator: string) {
    super(`Operator "${operator}" does not exist`, { code: "UNKNOWN_OPERATOR" });
    this.operator = operator;
  }
}

/** Raised when a custom operator has the name of a built-in one. */
export class OperatorConflictError extends RulixError {
  override readonly name: string = "OperatorConflictError";

  /** The name that is already taken. */
  readonly operator: string;

  constructor(operator: string) {
    super(`Operator "${operator}" is built in and cannot be replaced`, {
      code: "OPERATOR_CONFLICT",
    });
    this.operator = operator;
  }
}

/** Raised when an action has a name that no rule uses as its outcome type. */
export class UnusedActionError extends RulixError {
  override readonly name: string = "UnusedActionError";

  /** Name of the action that could never run. */
  readonly action: string;

  constructor(action: string) {
    super(`Action "${action}" would never run: no rule has an outcome of that type`, {
      code: "UNUSED_ACTION",
    });
    this.action = action;
  }
}

/** Raised when the engine is given a strategy that does not exist. */
export class InvalidStrategyError extends RulixError {
  override readonly name: string = "InvalidStrategyError";

  /** The rejected strategy. */
  readonly strategy: string;

  constructor(strategy: string) {
    super(`Strategy "${strategy}" does not exist: use "all" or "first"`, {
      code: "INVALID_STRATEGY",
    });
    this.strategy = strategy;
  }
}

/**
 * Raised when a date or time operator reads a fact that is not one, or that is not of the same kind as
 * the value it is compared with.
 */
export class InvalidDateTimeError extends RulixError {
  override readonly name: string = "InvalidDateTimeError";

  /** Path of the fact. Its value is not in the error, because it can be personal data. */
  readonly path: string;

  constructor(path: string) {
    super(`Fact "${path}" is not a date or a time that can be compared here`, {
      code: "INVALID_DATE_TIME",
    });
    this.path = path;
  }
}

/** Details of an {@link ActionFailedError}. */
export interface ActionFailedDetails {
  /** Identifier of the rule that ran the action. */
  readonly ruleId: string;
  /** Name of the action. */
  readonly action: string;
  /** Identifiers of the rules whose actions had already finished. Defaults to none. */
  readonly completedRuleIds?: readonly string[];
  /** Error thrown by the action. */
  readonly cause: Error;
}

/** Raised when a custom action throws. The original error is available in `cause`. */
export class ActionFailedError extends RulixError {
  override readonly name: string = "ActionFailedError";

  /** Identifier of the rule that ran the action. */
  readonly ruleId: string;

  /** Name of the action. */
  readonly action: string;

  /** Identifiers of the rules whose actions had already finished, to skip them in a retry. */
  readonly completedRuleIds: readonly string[];

  constructor({ ruleId, action, completedRuleIds = [], cause }: ActionFailedDetails) {
    super(`Action "${action}" of rule "${ruleId}" failed: ${cause.message}`, {
      code: "ACTION_FAILED",
      cause,
    });
    this.ruleId = ruleId;
    this.action = action;
    this.completedRuleIds = completedRuleIds;
  }
}
