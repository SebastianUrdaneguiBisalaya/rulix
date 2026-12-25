---
"@rulix/core": minor
---

Add `readFact` to read nested fact values and array items by a path such as `cart.items.0.sku`, and export `InvalidFactPathError`, which it throws for malformed or forbidden paths.
