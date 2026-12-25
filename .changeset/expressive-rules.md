---
"@rulix/core": minor
"@rulix/errors": minor
"@rulix/validation": minor
---

Rules can say more:

- `{ some, where }` holds when an item of a list meets a condition.
- `valueFrom` compares a fact with another fact.
- `ignoreCase` compares text without telling upper from lower case.
- `group` makes rules alternatives: only the first match of a group counts.
- The `exists` operator tells whether a fact is present.
- `notEqual`, `notIn` and `notContains` are the exact opposite of `equal`, `in` and `contains`, so they also match missing values. `in` and `notIn` with a value that is not a list are rejected when the engine is created.
- `ActionFailedError` has `completedRuleIds`, and `engine.run` accepts `skipRuleIds`, to retry without repeating finished actions.
