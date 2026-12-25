import { expect, test } from "bun:test";

import { RulixError as CoreError } from "@rulix/core";
import { RulixError } from "@rulix/errors";

test("re-exports the same RulixError class", () => {
  expect(CoreError).toBe(RulixError);
});
