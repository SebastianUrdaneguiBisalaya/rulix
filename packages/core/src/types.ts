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
  /** Compare text without telling upper from lower case. Defaults to `false`. */
  readonly ignoreCase?: boolean;
}

/**
 * Compares one fact with another.
 *
 * When `valueFrom` leads to no value there is nothing to compare with, so the comparison does not
 * hold, except with `notEqual`, `notIn` and `notContains`, which do.
 *
 * @example
 * ```ts
 * const overBudget: Condition = {
 *   fact: "cart.total",
 *   operator: "greaterThan",
 *   valueFrom: "customer.budget",
 * };
 * ```
 */
export interface FactComparisonCondition {
  /** Path of the fact to read, for example `cart.total`. */
  readonly fact: string;
  /** Name of the operator that compares both facts. */
  readonly operator: string;
  /** Path of the fact that the operator receives as its expected value. */
  readonly valueFrom: string;
  /** Compare text without telling upper from lower case. Defaults to `false`. */
  readonly ignoreCase?: boolean;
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

/**
 * Holds when at least one item of a list meets a condition. It does not hold when the list is empty
 * or missing. Items that are not objects are skipped: use `contains` for a list of plain values.
 *
 * @example
 * ```ts
 * const hasManyDrinks: Condition = {
 *   some: "cart.lines",
 *   where: {
 *     all: [
 *       { fact: "category", operator: "equal", value: "beverages" },
 *       { fact: "quantity", operator: "greaterThanOrEqual", value: 3 },
 *     ],
 *   },
 * };
 * ```
 */
export interface SomeCondition {
  /** Path of the list, for example `cart.lines`. */
  readonly some: string;
  /** Condition for each item. Its paths start at the item and cannot reach the other facts. */
  readonly where: Condition;
}

/**
 * Holds when a list has items and all of them meet a condition. Unlike `all` with no conditions, it
 * does not hold for an empty or missing list, so that missing data never passes. An item that is not
 * an object does not meet it.
 *
 * @example
 * ```ts
 * const allVerified: Condition = {
 *   every: "members",
 *   where: { fact: "verified", operator: "equal", value: true },
 * };
 * ```
 */
export interface EveryCondition {
  /** Path of the list, for example `members`. */
  readonly every: string;
  /** Condition for each item. Its paths start at the item and cannot reach the other facts. */
  readonly where: Condition;
}

/** A comparison, or a group of conditions nested to any depth. */
export type Condition =
  | ComparisonCondition
  | FactComparisonCondition
  | AllCondition
  | AnyCondition
  | NotCondition
  | SomeCondition
  | EveryCondition;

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
  /**
   * Makes rules alternatives: of the rules with the same group, only the first one that matches, in
   * evaluation order, produces its outcome. The ones after it are not evaluated.
   */
  readonly group?: string;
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

/** The result of comparing two facts. */
export interface FactComparisonExplanation extends FactComparisonCondition {
  readonly result: boolean;
  /** Value read from `fact`, absent when it is missing. */
  readonly actual?: JsonValue;
  /** Value read from `valueFrom`, absent when it is missing. */
  readonly expected?: JsonValue;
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

/** The result of one item of a list. */
export interface ItemExplanation {
  /** Position of the item in the list. */
  readonly index: number;
  readonly condition: ConditionExplanation;
}

/** The result of a `some` condition. */
export interface SomeExplanation {
  readonly result: boolean;
  readonly some: string;
  /** The items that were evaluated, up to the first one that meets the condition. */
  readonly items: readonly ItemExplanation[];
}

/** The result of an `every` condition. */
export interface EveryExplanation {
  readonly result: boolean;
  readonly every: string;
  /** The items that were evaluated, up to the first one that does not meet the condition. */
  readonly items: readonly ItemExplanation[];
}

/** A condition that was evaluated, with its result. It has the shape of the condition. */
export type ConditionExplanation =
  | ComparisonExplanation
  | FactComparisonExplanation
  | AllExplanation
  | AnyExplanation
  | NotExplanation
  | SomeExplanation
  | EveryExplanation;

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
