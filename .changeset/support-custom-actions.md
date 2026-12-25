---
"@rulix/core": minor
---

Accept custom actions in `createEngine` through the `actions` option, and add `engine.run`, which evaluates the facts and runs the action named as the `type` of each outcome. A failing action raises `ActionFailedError`, now exported from core. `engine.evaluate` runs no actions.
