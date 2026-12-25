import type { z } from "zod";

import type { ValidationIssue } from "@rulix/errors";

/** Gives the problems found by Zod the shape of the Rulix errors. */
export const toIssues = (error: z.ZodError): readonly ValidationIssue[] =>
  error.issues.map(({ message, path }) => ({
    path: path.map((key) => (typeof key === "symbol" ? String(key) : key)),
    message,
  }));
