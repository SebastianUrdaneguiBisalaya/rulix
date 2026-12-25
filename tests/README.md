# Tests

Unit tests live next to their package in `packages/*/tests`. This folder holds tests that cross package boundaries.

- `integration/`: checks on the built packages, such as ESM and CommonJS loading. Run `bun run build` first.
- `industries/`: realistic rule sets, one folder per industry (for example `retail/`, `ecommerce/`, `ticketing/`, `government/`). Each has a `basic`, `intermediate` and `advanced` scenario that checks the results and measures how long they take.
