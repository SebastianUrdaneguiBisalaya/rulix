---
"@rulix/core": minor
"@rulix/errors": minor
---

Accept custom operators in `createEngine` through the `operators` option. A custom operator cannot reuse the name of a built-in one: the engine raises `OperatorConflictError`, with the code `OPERATOR_CONFLICT`.
