import type { z } from "zod";

import type { Facts, FactValue } from "@rulix/core";
import { FactsValidationError } from "@rulix/errors";

import { toIssues } from "./to-issues";

/**
 * Checks facts with your own Zod schema and gives them the type inferred from it.
 *
 * The result is what the schema produces, and the input is not mutated. `z.object` drops the keys it
 * does not declare, so declare every fact that your rules read. Defaults, coercions and transforms
 * apply, and the schema has to produce values that rules can read: a `z.date()` or a
 * `z.looseObject` does not type check. The schema must be synchronous.
 *
 * @throws {FactsValidationError} With every problem found and its path, such as `cart.total`.
 *
 * @example
 * ```ts
 * const factsSchema = z.object({ cart: z.object({ total: z.number() }) });
 *
 * const facts = parseFacts(factsSchema, await loadCart());
 * facts.cart.total; // number
 * engine.evaluate(facts);
 * ```
 */
export const parseFacts = <Parsed extends Facts>(
  schema: z.ZodType<Parsed>,
  input: FactValue,
): Parsed => {
  const result = schema.safeParse(input);

  if (!result.success) {
    throw new FactsValidationError(toIssues(result.error));
  }

  return result.data;
};
