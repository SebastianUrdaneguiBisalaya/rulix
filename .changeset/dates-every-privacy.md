---
"@rulix/core": minor
"@rulix/errors": minor
"@rulix/validation": minor
---

- Add the `dateBefore`, `dateOnOrBefore`, `dateAfter` and `dateOnOrAfter` operators, which compare dates written as `YYYY-MM-DD` and raise `InvalidDateError` for a fact written in another way.
- Add the `{ every, where }` condition, which holds when a list has items and all of them meet a condition.
- Add the `omitFactValues` option to `engine.explain`, to leave out the values read from the facts.
