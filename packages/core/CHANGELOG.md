# @rulix/core

## 0.1.0

### Minor Changes

- [#25](https://github.com/SebastianUrdaneguiBisalaya/rulix/pull/25) [`f9fdbd4`](https://github.com/SebastianUrdaneguiBisalaya/rulix/commit/f9fdbd4630715b116db97cd5f44af433abbc95be) Thanks [@SebastianUrdaneguiBisalaya](https://github.com/SebastianUrdaneguiBisalaya)! - Add the built-in equality, comparison, list and text operators, export the `Operator` and `BuiltInOperator` types, and export `UnknownOperatorError`.

- [#28](https://github.com/SebastianUrdaneguiBisalaya/rulix/pull/28) [`6921953`](https://github.com/SebastianUrdaneguiBisalaya/rulix/commit/6921953d2e6e71ef41127756f600258d08c674c8) Thanks [@SebastianUrdaneguiBisalaya](https://github.com/SebastianUrdaneguiBisalaya)! - Add `createEngine`, which evaluates rules by priority in a single pass with the `all` or `first` strategy.

- [#23](https://github.com/SebastianUrdaneguiBisalaya/rulix/pull/23) [`461c50b`](https://github.com/SebastianUrdaneguiBisalaya/rulix/commit/461c50ba60ed0d8fdb07c94b8c781c7ebe73d477) Thanks [@SebastianUrdaneguiBisalaya](https://github.com/SebastianUrdaneguiBisalaya)! - Add a specific error with a typed, stable code for each known failure, and type the `code` of `RulixError`.

- [#27](https://github.com/SebastianUrdaneguiBisalaya/rulix/pull/27) [`a1db31a`](https://github.com/SebastianUrdaneguiBisalaya/rulix/commit/a1db31a5c028498b2aa779e7fe92194c844db6d5) Thanks [@SebastianUrdaneguiBisalaya](https://github.com/SebastianUrdaneguiBisalaya)! - Check and compile rules once, ahead of their evaluation, and export `InvalidRuleError`, which identifies the rule that cannot be used.

- [#31](https://github.com/SebastianUrdaneguiBisalaya/rulix/pull/31) [`fc49e24`](https://github.com/SebastianUrdaneguiBisalaya/rulix/commit/fc49e242783c4f0490b124f3709ed770ab2bb5b4) Thanks [@SebastianUrdaneguiBisalaya](https://github.com/SebastianUrdaneguiBisalaya)! - Add the `allowUnusedActions` option, to share actions between engines, and the `requireActions` option, to reject a rule whose outcome type has no action.

- [#37](https://github.com/SebastianUrdaneguiBisalaya/rulix/pull/37) [`0952dc8`](https://github.com/SebastianUrdaneguiBisalaya/rulix/commit/0952dc82b2ef2e5b64be4843f32e9c37cac44cdd) Thanks [@SebastianUrdaneguiBisalaya](https://github.com/SebastianUrdaneguiBisalaya)! - Add the `containsWord` operator, which finds a word or phrase in a text only as whole words: `down` is not found in `download`.

- [#38](https://github.com/SebastianUrdaneguiBisalaya/rulix/pull/38) [`c3cc29f`](https://github.com/SebastianUrdaneguiBisalaya/rulix/commit/c3cc29fdb20951ec52c4bb3340b69ec513a81548) Thanks [@SebastianUrdaneguiBisalaya](https://github.com/SebastianUrdaneguiBisalaya)! - - Add the `before`, `atOrBefore`, `after` and `atOrAfter` operators, which compare dates, times of day, or dates with times, with or without a zone, and raise `InvalidDateTimeError` for a fact that cannot be compared.
  - Add the `{ every, where }` condition, which holds when a list has items and all of them meet a condition.
  - Add the `omitFactValues` option to `engine.explain`, to leave out the values read from the facts.

- [#22](https://github.com/SebastianUrdaneguiBisalaya/rulix/pull/22) [`900375d`](https://github.com/SebastianUrdaneguiBisalaya/rulix/commit/900375d74e4c195dc3737592d2646a47e5a476d6) Thanks [@SebastianUrdaneguiBisalaya](https://github.com/SebastianUrdaneguiBisalaya)! - Add the types for rules, conditions, facts, outcomes and evaluation results.

- [#26](https://github.com/SebastianUrdaneguiBisalaya/rulix/pull/26) [`0101157`](https://github.com/SebastianUrdaneguiBisalaya/rulix/commit/01011574de9ab2bb0e2ceb9b5981fef1bcdafed3) Thanks [@SebastianUrdaneguiBisalaya](https://github.com/SebastianUrdaneguiBisalaya)! - Evaluate `all`, `any` and `not` conditions nested to any depth. Groups stop as soon as their result is known, an empty `all` holds and an empty `any` does not.

- [#31](https://github.com/SebastianUrdaneguiBisalaya/rulix/pull/31) [`8ac6e35`](https://github.com/SebastianUrdaneguiBisalaya/rulix/commit/8ac6e3518220927567db7a9d83b7ff95653851ca) Thanks [@SebastianUrdaneguiBisalaya](https://github.com/SebastianUrdaneguiBisalaya)! - Add `engine.explain`, which evaluates the facts and returns a JSON-serializable explanation of every condition that was evaluated.

- [#36](https://github.com/SebastianUrdaneguiBisalaya/rulix/pull/36) [`0e850cb`](https://github.com/SebastianUrdaneguiBisalaya/rulix/commit/0e850cbbe7ed2f1be0c20ad3ca0db6d03c6e037f) Thanks [@SebastianUrdaneguiBisalaya](https://github.com/SebastianUrdaneguiBisalaya)! - Rules can say more:
  
  - `{ some, where }` holds when an item of a list meets a condition.
  - `valueFrom` compares a fact with another fact.
  - `ignoreCase` compares text without telling upper from lower case.
  - `group` makes rules alternatives: only the first match of a group counts.
  - The `exists` operator tells whether a fact is present.
  - `notEqual`, `notIn` and `notContains` are the exact opposite of `equal`, `in` and `contains`, so they also match missing values. `in` and `notIn` with a value that is not a list are rejected when the engine is created.
  - `ActionFailedError` has `completedRuleIds`, and `engine.run` accepts `skipRuleIds`, to retry without repeating finished actions.

- [#24](https://github.com/SebastianUrdaneguiBisalaya/rulix/pull/24) [`8a34911`](https://github.com/SebastianUrdaneguiBisalaya/rulix/commit/8a349110e7e0e1859fe7de6dbd123737488463b8) Thanks [@SebastianUrdaneguiBisalaya](https://github.com/SebastianUrdaneguiBisalaya)! - Add `readFact` to read nested fact values and array items by a path such as `cart.items.0.sku`, and export `InvalidFactPathError`, which it throws for malformed or forbidden paths.

- [#31](https://github.com/SebastianUrdaneguiBisalaya/rulix/pull/31) [`544e368`](https://github.com/SebastianUrdaneguiBisalaya/rulix/commit/544e368af52d9b147475544da0848e4766a694e1) Thanks [@SebastianUrdaneguiBisalaya](https://github.com/SebastianUrdaneguiBisalaya)! - Reject an unknown `strategy` when the engine is created, with `InvalidStrategyError` and the code `INVALID_STRATEGY`, instead of evaluating with `all`.

- [#31](https://github.com/SebastianUrdaneguiBisalaya/rulix/pull/31) [`4ad6a72`](https://github.com/SebastianUrdaneguiBisalaya/rulix/commit/4ad6a723ea4d32988f30221b8605cf43c04a5216) Thanks [@SebastianUrdaneguiBisalaya](https://github.com/SebastianUrdaneguiBisalaya)! - Reject, when the engine is created, an action that no rule uses as its outcome type, such as a misspelled one, with `UnusedActionError` and the code `UNUSED_ACTION`.

- [#30](https://github.com/SebastianUrdaneguiBisalaya/rulix/pull/30) [`ae64c99`](https://github.com/SebastianUrdaneguiBisalaya/rulix/commit/ae64c99b75a6d8c630ccf7bef4ca525087395d8f) Thanks [@SebastianUrdaneguiBisalaya](https://github.com/SebastianUrdaneguiBisalaya)! - Accept custom actions in `createEngine` through the `actions` option, and add `engine.run`, which evaluates the facts and runs the action named as the `type` of each outcome. A failing action raises `ActionFailedError`, now exported from core. `engine.evaluate` runs no actions.

- [#29](https://github.com/SebastianUrdaneguiBisalaya/rulix/pull/29) [`f2ef13d`](https://github.com/SebastianUrdaneguiBisalaya/rulix/commit/f2ef13d7addd48964a3f4b5a4b286c5f56eff193) Thanks [@SebastianUrdaneguiBisalaya](https://github.com/SebastianUrdaneguiBisalaya)! - Accept custom operators in `createEngine` through the `operators` option. A custom operator cannot reuse the name of a built-in one: the engine raises `OperatorConflictError`, with the code `OPERATOR_CONFLICT`.

### Patch Changes

- [#34](https://github.com/SebastianUrdaneguiBisalaya/rulix/pull/34) [`2d1c999`](https://github.com/SebastianUrdaneguiBisalaya/rulix/commit/2d1c999b87e6527e6fe84d5f79bdecc8e9ad9469) Thanks [@SebastianUrdaneguiBisalaya](https://github.com/SebastianUrdaneguiBisalaya)! - Make `createEngine` and `evaluate` faster.
- Updated dependencies [[`461c50b`](https://github.com/SebastianUrdaneguiBisalaya/rulix/commit/461c50ba60ed0d8fdb07c94b8c781c7ebe73d477), [`c3cc29f`](https://github.com/SebastianUrdaneguiBisalaya/rulix/commit/c3cc29fdb20951ec52c4bb3340b69ec513a81548), [`0e850cb`](https://github.com/SebastianUrdaneguiBisalaya/rulix/commit/0e850cbbe7ed2f1be0c20ad3ca0db6d03c6e037f), [`544e368`](https://github.com/SebastianUrdaneguiBisalaya/rulix/commit/544e368af52d9b147475544da0848e4766a694e1), [`4ad6a72`](https://github.com/SebastianUrdaneguiBisalaya/rulix/commit/4ad6a723ea4d32988f30221b8605cf43c04a5216), [`f2ef13d`](https://github.com/SebastianUrdaneguiBisalaya/rulix/commit/f2ef13d7addd48964a3f4b5a4b286c5f56eff193)]:
  - @rulix/errors@0.1.0
