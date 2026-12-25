import { describe, expect, test } from "bun:test";

import { RulixError } from "@rulix/errors";

describe("RulixError", () => {
  test("exposes its name, code and message", () => {
    const error = new RulixError("Something failed", { code: "EXAMPLE" });

    expect(error).toBeInstanceOf(Error);
    expect(error.name).toBe("RulixError");
    expect(error.code).toBe("EXAMPLE");
    expect(error.message).toBe("Something failed");
    expect("cause" in error).toBe(false);
  });

  test("keeps the original cause", () => {
    const cause = new Error("root cause");

    expect(new RulixError("Wrapped", { code: "EXAMPLE", cause }).cause).toBe(cause);
  });
});
