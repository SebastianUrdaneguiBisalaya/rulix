import { RulixError } from "./rulix-error";

/** One problem found while validating a value. */
export interface ValidationIssue {
  /** Keys and indexes that lead to the problem. Empty when it affects the whole value. */
  readonly path: readonly (string | number)[];
  /** Description of the problem. */
  readonly message: string;
}

const summarize = (subject: string, issues: readonly ValidationIssue[]): string => {
  const lines = issues.map(({ path, message }) =>
    path.length === 0 ? `- ${message}` : `- ${path.join(".")}: ${message}`,
  );
  return [`${subject} failed validation`, ...lines].join("\n");
};

/** Raised when rules do not match the expected schema. */
export class RulesValidationError extends RulixError {
  override readonly name: string = "RulesValidationError";

  /** Every problem found in the rules. */
  readonly issues: readonly ValidationIssue[];

  constructor(issues: readonly ValidationIssue[]) {
    super(summarize("Rules", issues), { code: "RULES_VALIDATION_FAILED" });
    this.issues = issues;
  }
}

/** Raised when facts do not match the schema provided by the user. */
export class FactsValidationError extends RulixError {
  override readonly name: string = "FactsValidationError";

  /** Every problem found in the facts. */
  readonly issues: readonly ValidationIssue[];

  constructor(issues: readonly ValidationIssue[]) {
    super(summarize("Facts", issues), { code: "FACTS_VALIDATION_FAILED" });
    this.issues = issues;
  }
}
