import { z } from "zod";

import type { Condition, JsonValue, Rule } from "@rulix/core";
import { RulesValidationError } from "@rulix/errors";

import { toIssues } from "./to-issues";

// Unknown keys are rejected everywhere, so that a misspelled one such as `priorty` is not ignored.
const name = z.string().min(1);

const comparison = { fact: name, operator: name, ignoreCase: z.boolean().optional() };
const valueComparisonSchema = z.strictObject({ ...comparison, value: z.json() });
const factComparisonSchema = z.strictObject({ ...comparison, valueFrom: name });

const isObject = (value: object): boolean =>
  typeof value === "object" && value !== null && !Array.isArray(value);

// Adds the problems of a nested schema, keeping their paths.
const report = (result: z.ZodSafeParseResult<object>, context: z.RefinementCtx): void => {
  for (const { message, path } of result.error?.issues ?? []) {
    context.addIssue({ code: "custom", message, path });
  }
};

// A plain union would only say that no member matched, without the path of the problem, so the
// schema is chosen by the key that the condition has.
const conditionSchema: z.ZodType<Condition> = z
  .custom<Condition>()
  .superRefine((condition, context) => {
    const kinds = isObject(condition)
      ? Object.keys(conditionSchemas).filter((key) => Object.hasOwn(condition, key))
      : [];
    const [kind] = kinds;
    const schema =
      kind === "fact" && Object.hasOwn(condition, "valueFrom")
        ? factComparisonSchema
        : kind !== undefined && conditionSchemas[kind];

    if (kinds.length !== 1 || !schema) {
      context.addIssue({
        code: "custom",
        message: "A condition needs exactly one of `all`, `any`, `not`, `some`, `every` or `fact`",
      });
      return;
    }

    report(schema.safeParse(condition), context);
  });

const conditionSchemas: Readonly<Record<string, z.ZodType<object>>> = {
  all: z.strictObject({ all: z.array(conditionSchema) }),
  any: z.strictObject({ any: z.array(conditionSchema) }),
  not: z.strictObject({ not: conditionSchema }),
  some: z.strictObject({ some: name, where: conditionSchema }),
  every: z.strictObject({ every: name, where: conditionSchema }),
  fact: valueComparisonSchema,
};

const ruleSchema = z.strictObject({
  id: name,
  priority: z.number().optional(),
  group: name.optional(),
  when: conditionSchema,
  then: z.strictObject({ type: name, params: z.record(z.string(), z.json()).optional() }),
});

const ruleListSchema = z.array(ruleSchema).superRefine((rules, context) => {
  const ids = new Set<string>();

  for (const [index, { id }] of rules.entries()) {
    if (ids.has(id)) {
      context.addIssue({
        code: "custom",
        message: `Another rule has the id "${id}"`,
        path: [index, "id"],
      });
    }
    ids.add(id);
  }
});

// Only checks, so that the valid input is returned as it is, without copies or conversions.
const rulesSchema = z
  .custom<readonly Rule[]>()
  .superRefine((rules, context) => report(ruleListSchema.safeParse(rules), context));

/**
 * Checks rules loaded from any source and gives them their type. The valid value is returned as is.
 *
 * It checks the shape of the rules and that their identifiers are unique. Paths and operator names
 * are checked by `createEngine`, which knows the custom operators.
 *
 * @throws {RulesValidationError} With every problem found and its path, such as `0.when.all.1.fact`.
 *
 * @example
 * ```ts
 * const rules = parseRules(JSON.parse(await loadRules()));
 * const engine = createEngine({ rules });
 * ```
 */
export const parseRules = (input: JsonValue): readonly Rule[] => {
  const result = rulesSchema.safeParse(input);

  if (!result.success) {
    throw new RulesValidationError(toIssues(result.error));
  }

  return result.data;
};
