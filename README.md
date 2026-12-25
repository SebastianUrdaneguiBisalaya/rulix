# Rulix

[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](./LICENSE)

A project-agnostic rules engine for TypeScript. Keep business decisions as data, and evaluate them anywhere JavaScript runs.

> [!IMPORTANT]
> Rulix is in early development. The engine is not implemented and the packages are not on npm yet. The examples below show the planned API, which may change.

## Why Rulix

- **Rules as data.** Rules are plain JSON, so you can store, version and edit them without a deployment.
- **Extensible.** Add your own operators and actions as TypeScript functions.
- **Agnostic.** Rulix has no database connection and makes no network calls. You load the rules and data from wherever you keep them.
- **Strictly typed.** The code contains no `any`, `unknown` or `never`.
- **ESM and CommonJS.** Both formats ship with type declarations and target ES2022.

## Packages

| Package             | Purpose                              |
| ------------------- | ------------------------------------ |
| `@rulix/core`       | Rules engine                         |
| `@rulix/validation` | Zod validation for rules and data    |
| `@rulix/errors`     | Typed errors shared by every package |

## Installation

```bash
npm install @rulix/core
pnpm add @rulix/core
yarn add @rulix/core
bun add @rulix/core
```

To validate rules and data at runtime, also install the validation package and Zod:

```bash
npm install @rulix/validation zod
pnpm add @rulix/validation zod
yarn add @rulix/validation zod
bun add @rulix/validation zod
```

## How it works

1. **Load** rules and facts from your own source. Facts are the data a decision depends on, such as a cart or a ticket.
2. **Create** an engine with those rules, plus any custom operators.
3. **Evaluate** the facts. The engine checks rules by priority, highest first.
4. **Act** on the outcomes of the rules that match. Rulix returns them; your application decides what to do.

Choose a strategy to control the result: `all` returns every match, and `first` stops at the first one.

## Examples

### Basic: a supermarket discount

Give 10% off purchases of 100 or more.

```ts
import { createEngine } from "@rulix/core";

const engine = createEngine({
  strategy: "all",
  rules: [
    {
      id: "ten-percent-off",
      when: { fact: "cart.total", operator: "greaterThanOrEqual", value: 100 },
      then: { type: "discount", params: { percent: 10 } },
    },
  ],
});

const result = engine.evaluate({ cart: { total: 120 } });
// result.outcomes: [{ ruleId: "ten-percent-off", type: "discount", params: { percent: 10 } }]
```

### Intermediate: support ticket routing

Combine conditions and use priorities. Only the first match applies.

```ts
const engine = createEngine({
  strategy: "first",
  rules: [
    {
      id: "enterprise-outage",
      priority: 100,
      when: {
        all: [
          { fact: "customer.plan", operator: "equal", value: "enterprise" },
          { fact: "ticket.severity", operator: "in", value: ["critical", "high"] },
        ],
      },
      then: { type: "assign", params: { team: "on-call", responseMinutes: 15 } },
    },
    {
      id: "default-queue",
      priority: 0,
      when: { fact: "ticket.status", operator: "equal", value: "open" },
      then: { type: "assign", params: { team: "support", responseMinutes: 480 } },
    },
  ],
});
```

### Advanced: public benefit eligibility

Load rules from your own storage, validate them, nest conditions and add a custom operator.

```ts
import { createEngine } from "@rulix/core";
import { parseRules } from "@rulix/validation";

// loadRules is your code: a database query, a file, an API call.
const rules = parseRules(await loadRules("housing-benefit"));
/*
  [{
    "id": "eligible-household",
    "when": {
      "all": [
        { "fact": "applicant.region", "operator": "sameRegion", "value": "PE-LIM" },
        { "any": [
          { "fact": "household.income", "operator": "lessThan", "value": 1500 },
          { "fact": "household.dependents", "operator": "greaterThanOrEqual", "value": 3 }
        ] },
        { "not": { "fact": "applicant.hasActiveBenefit", "operator": "equal", "value": true } }
      ]
    },
    "then": { "type": "approve", "params": { "program": "housing" } }
  }]
*/

const engine = createEngine({
  strategy: "all",
  rules,
  operators: {
    sameRegion: (actual, expected) => actual === expected,
  },
});
```

## Contributing

Read the [contributing guide](./CONTRIBUTING.md) to set up the project, and the [security policy](./SECURITY.md) to report a vulnerability.

## License

[MIT](./LICENSE) © [Sebastian Marat Urdanegui Bisalaya](https://sebastianurdanegui.com)
