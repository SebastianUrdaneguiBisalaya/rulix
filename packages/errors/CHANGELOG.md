# @rulix/errors

## 0.1.0

### Minor Changes

- [#23](https://github.com/SebastianUrdaneguiBisalaya/rulix/pull/23) [`461c50b`](https://github.com/SebastianUrdaneguiBisalaya/rulix/commit/461c50ba60ed0d8fdb07c94b8c781c7ebe73d477) Thanks [@SebastianUrdaneguiBisalaya](https://github.com/SebastianUrdaneguiBisalaya)! - Add a specific error with a typed, stable code for each known failure, and type the `code` of `RulixError`.

- [#38](https://github.com/SebastianUrdaneguiBisalaya/rulix/pull/38) [`c3cc29f`](https://github.com/SebastianUrdaneguiBisalaya/rulix/commit/c3cc29fdb20951ec52c4bb3340b69ec513a81548) Thanks [@SebastianUrdaneguiBisalaya](https://github.com/SebastianUrdaneguiBisalaya)! - - Add the `before`, `atOrBefore`, `after` and `atOrAfter` operators, which compare dates, times of day, or dates with times, with or without a zone, and raise `InvalidDateTimeError` for a fact that cannot be compared.
  - Add the `{ every, where }` condition, which holds when a list has items and all of them meet a condition.
  - Add the `omitFactValues` option to `engine.explain`, to leave out the values read from the facts.

- [#36](https://github.com/SebastianUrdaneguiBisalaya/rulix/pull/36) [`0e850cb`](https://github.com/SebastianUrdaneguiBisalaya/rulix/commit/0e850cbbe7ed2f1be0c20ad3ca0db6d03c6e037f) Thanks [@SebastianUrdaneguiBisalaya](https://github.com/SebastianUrdaneguiBisalaya)! - Rules can say more:
  
  - `{ some, where }` holds when an item of a list meets a condition.
  - `valueFrom` compares a fact with another fact.
  - `ignoreCase` compares text without telling upper from lower case.
  - `group` makes rules alternatives: only the first match of a group counts.
  - The `exists` operator tells whether a fact is present.
  - `notEqual`, `notIn` and `notContains` are the exact opposite of `equal`, `in` and `contains`, so they also match missing values. `in` and `notIn` with a value that is not a list are rejected when the engine is created.
  - `ActionFailedError` has `completedRuleIds`, and `engine.run` accepts `skipRuleIds`, to retry without repeating finished actions.

- [#31](https://github.com/SebastianUrdaneguiBisalaya/rulix/pull/31) [`544e368`](https://github.com/SebastianUrdaneguiBisalaya/rulix/commit/544e368af52d9b147475544da0848e4766a694e1) Thanks [@SebastianUrdaneguiBisalaya](https://github.com/SebastianUrdaneguiBisalaya)! - Reject an unknown `strategy` when the engine is created, with `InvalidStrategyError` and the code `INVALID_STRATEGY`, instead of evaluating with `all`.

- [#31](https://github.com/SebastianUrdaneguiBisalaya/rulix/pull/31) [`4ad6a72`](https://github.com/SebastianUrdaneguiBisalaya/rulix/commit/4ad6a723ea4d32988f30221b8605cf43c04a5216) Thanks [@SebastianUrdaneguiBisalaya](https://github.com/SebastianUrdaneguiBisalaya)! - Reject, when the engine is created, an action that no rule uses as its outcome type, such as a misspelled one, with `UnusedActionError` and the code `UNUSED_ACTION`.

- [#29](https://github.com/SebastianUrdaneguiBisalaya/rulix/pull/29) [`f2ef13d`](https://github.com/SebastianUrdaneguiBisalaya/rulix/commit/f2ef13d7addd48964a3f4b5a4b286c5f56eff193) Thanks [@SebastianUrdaneguiBisalaya](https://github.com/SebastianUrdaneguiBisalaya)! - Accept custom operators in `createEngine` through the `operators` option. A custom operator cannot reuse the name of a built-in one: the engine raises `OperatorConflictError`, with the code `OPERATOR_CONFLICT`.
