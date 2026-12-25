/** A JSON value that is not an array or an object. */
export type JsonPrimitive = string | number | boolean | null;

/** An object that contains only JSON values. */
export interface JsonObject {
  readonly [key: string]: JsonValue;
}

/** Any value that survives `JSON.stringify` and `JSON.parse` unchanged. */
export type JsonValue = JsonPrimitive | readonly JsonValue[] | JsonObject;

/** A value found in the facts. It is `undefined` when an optional value is missing. */
export type FactValue = JsonPrimitive | undefined | readonly FactValue[] | Facts;

/**
 * The data that rules are evaluated against, such as a cart or a ticket.
 *
 * Declare your own fact types with `type` instead of `interface`: TypeScript does not consider an
 * interface compatible with an index signature.
 */
export interface Facts {
  readonly [key: string]: FactValue;
}

/** Compares one fact with a fixed value. */
export interface ComparisonCondition {
  /** Path of the fact to read, for example `cart.total`. */
  readonly fact: string;
  /** Name of the operator that compares the fact with `value`. */
  readonly operator: string;
  /** Value that the operator receives next to the fact. */
  readonly value: JsonValue;
}

/**
 * Holds when every nested condition holds. An empty list holds, because no condition in it fails, so
 * a rule with `{ all: [] }` always matches.
 */
export interface AllCondition {
  readonly all: readonly Condition[];
}

/** Holds when at least one nested condition holds. An empty list never holds. */
export interface AnyCondition {
  readonly any: readonly Condition[];
}

/** Holds when the nested condition does not hold. */
export interface NotCondition {
  readonly not: Condition;
}

/** A comparison, or a group of conditions nested to any depth. */
export type Condition = ComparisonCondition | AllCondition | AnyCondition | NotCondition;

/** What a rule produces when its condition holds. */
export interface Outcome {
  /** Name your application uses to decide what to do, for example `discount`. */
  readonly type: string;
  /** Extra data for the outcome. */
  readonly params?: JsonObject;
}

/**
 * A business decision expressed as JSON data.
 *
 * @example
 * ```ts
 * const rule: Rule = {
 *   id: "ten-percent-off",
 *   when: { fact: "cart.total", operator: "greaterThanOrEqual", value: 100 },
 *   then: { type: "discount", params: { percent: 10 } },
 * };
 * ```
 */
export interface Rule {
  /** Identifier of the rule, unique within an engine. */
  readonly id: string;
  /** Rules with a higher priority are evaluated first. Defaults to `0`. */
  readonly priority?: number;
  /** Condition that the facts must meet. */
  readonly when: Condition;
  /** Outcome produced when the condition holds. */
  readonly then: Outcome;
}

/** An outcome together with the rule that produced it. */
export interface RuleOutcome extends Outcome {
  /** Identifier of the rule that matched. */
  readonly ruleId: string;
}

/** The result of evaluating a set of rules against some facts. */
export interface EvaluationResult {
  /** Outcomes of the rules that matched, in evaluation order. */
  readonly outcomes: readonly RuleOutcome[];
}

/** The result of a comparison, with the values that were compared. */
export interface ComparisonExplanation extends ComparisonCondition {
  readonly result: boolean;
  /**
   * Value read from the facts, absent when it is missing. It is a copy written as
   * `JSON.stringify` would write it, so a number such as `NaN` appears as `null`.
   */
  readonly actual?: JsonValue;
}

/** The result of an `all` group. */
export interface AllExplanation {
  readonly result: boolean;
  /** The conditions that were evaluated, up to the first one that does not hold. */
  readonly all: readonly ConditionExplanation[];
}

/** The result of an `any` group. */
export interface AnyExplanation {
  readonly result: boolean;
  /** The conditions that were evaluated, up to the first one that holds. */
  readonly any: readonly ConditionExplanation[];
}

/** The result of a `not` condition. */
export interface NotExplanation {
  readonly result: boolean;
  readonly not: ConditionExplanation;
}

/** A condition that was evaluated, with its result. It has the shape of the condition. */
export type ConditionExplanation =
  | ComparisonExplanation
  | AllExplanation
  | AnyExplanation
  | NotExplanation;

/** Why a rule matched or not. */
export interface RuleExplanation {
  readonly ruleId: string;
  readonly matched: boolean;
  readonly condition: ConditionExplanation;
}

/** The result of an evaluation together with its explanation. */
export interface ExplainedResult extends EvaluationResult {
  /** The rules that were evaluated, in evaluation order. */
  readonly explanation: readonly RuleExplanation[];
}
