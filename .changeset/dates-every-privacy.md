---
"@rulix/core": minor
"@rulix/errors": minor
"@rulix/validation": minor
---

- Add the `before`, `atOrBefore`, `after` and `atOrAfter` operators, which compare dates, times of day, or dates with times, with or without a zone, and raise `InvalidDateTimeError` for a fact that cannot be compared.
- Add the `{ every, where }` condition, which holds when a list has items and all of them meet a condition.
- Add the `omitFactValues` option to `engine.explain`, to leave out the values read from the facts.
