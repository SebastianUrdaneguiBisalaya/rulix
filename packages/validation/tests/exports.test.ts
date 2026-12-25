import { expect, test } from "bun:test";

import { RulixError } from "@rulix/errors";
import { RulixError as ValidationError } from "@rulix/validation";

test("re-exports the same RulixError class", () => {
  expect(ValidationError).toBe(RulixError);
});
