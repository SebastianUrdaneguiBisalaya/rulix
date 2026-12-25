# Rulix

[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](./LICENSE)

A project-agnostic rules engine for TypeScript. Keep business decisions as data, and evaluate them anywhere JavaScript runs.

> [!IMPORTANT]
> Rulix is in early development. The packages are not on npm yet, and the API may change.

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

## Performance

An engine does its expensive work once. `createEngine` checks every rule and turns it into functions, and `evaluate` only calls them. Create the engine when your rules change, and reuse it for every evaluation.

| Rule set | Rules | `createEngine` | `evaluate` |
| -------- | ----: | -------------: | ---------: |
| Small    |    10 |         6.2 µs |    0.67 µs |
| Medium   |   100 |          57 µs |     9.3 µs |
| Large    | 1,000 |         613 µs |     118 µs |

Measured with Bun 1.4.2 on an Apple M2 with macOS 27.0.1, from the TypeScript sources. Each figure is the median of seven runs of `bun run bench`. Node.js and browsers were not measured, and your figures will differ with your hardware, rules and facts.

Each rule has up to five comparisons in nested `all`, `any` and `not` groups. Two of every three rules match, and every evaluation returns all the matches.

### What the measurements show

- **Evaluation grows with the number of rules.** Every rule is evaluated, so the time grows roughly with the rules. In these sets, ten times as many rules took 13 to 14 times as long. One evaluation of 1,000 rules takes about 0.12 ms.
- **Creation costs five to nine evaluations.** Creating a new engine for every request adds that cost to each one.
- **Order your conditions.** A group stops as soon as its result is known. Put the condition that most often settles it first.
- **The `first` strategy can do less work**, because it stops at the first match. These figures use `all`, the default.
- **`explain` is separate.** It records every condition it evaluates, so it does more work than `evaluate`. It was not measured; `evaluate` does none of that work.

### What was optimized

Profiling showed that evaluation spent its time reading facts and calling groups, and that creation spent part of its time on temporary arrays. Replacing those callbacks and arrays with plain loops changed the medians as follows:

| Rule set | `createEngine` before |  after | `evaluate` before |   after |
| -------- | --------------------: | -----: | ----------------: | ------: |
| Small    |                7.4 µs | 6.2 µs |           0.78 µs | 0.67 µs |
| Medium   |                 69 µs |  57 µs |           11.4 µs |  9.3 µs |
| Large    |                790 µs | 613 µs |            135 µs |  118 µs |

Two other ideas were tried and left out. Copying outcomes with `Object.assign` was slower than object spread. Caching parsed fact paths made creation about 15% faster, but the tried cache was never emptied, and the benchmark, which repeats four paths, favors it.

## Industry examples

Each industry has a basic, an intermediate and an advanced scenario in [`tests/industries`](./tests/industries). Each one explains its problem and rules, checks the results and prints how long it takes. They run with `bun run test`.

### Supermarket

| Scenario                                                       | What it does                                                          | Median time |
| -------------------------------------------------------------- | --------------------------------------------------------------------- | ----------: |
| [Basic](./tests/industries/retail/basic.test.ts)               | One checkout against 3 discount rules.                                |      0.4 µs |
| [Intermediate](./tests/industries/retail/intermediate.test.ts) | A checkout with 50 lines: legal limits, offers per line and per cart. |   6 to 7 µs |
| [Advanced](./tests/industries/retail/advanced.test.ts)         | Validates and reviews 5,000 perishable products with stored rules.    |      2.3 ms |

Measured with Bun 1.4.2 on an Apple M2, as the median of 201 runs. Times this short change between runs and machines.

#### What these scenarios show

- **Validation can cost more than the rules.** In the advanced scenario, checking the 5,000 records with `parseFacts` alone took about 1.9 ms, and evaluating them without it about 0.8 ms. Validate data that comes from outside, and do not validate the same record twice.
- **A rule cannot loop over a list.** An offer per product, such as three for two, needs its own engine that evaluates each line. `contains` only finds an item that is equal as a whole.
- **A rule compares one fact with a fixed value.** To compare two facts, such as the days that stock lasts against the days before it expires, put both in one object and write a custom operator.
- **Rules do not calculate.** The application computes totals, days to expiry and the final price. A rule decides which offer applies.
- **Write money in cents.** Whole numbers avoid the rounding errors of decimals.
- **`requireActions` fits decisions that must be carried out.** A rule whose outcome type has no action then fails when the engine is created, not on the shop floor.

### Online store

| Scenario                                                          | What it does                                                          |   Median time |
| ----------------------------------------------------------------- | --------------------------------------------------------------------- | ------------: |
| [Basic](./tests/industries/ecommerce/basic.test.ts)               | Shipping options of one order.                                        | 0.5 to 0.7 µs |
| [Intermediate](./tests/industries/ecommerce/intermediate.test.ts) | Fraud screening of one order, with the `first` strategy.              | 0.7 to 0.8 µs |
| [Advanced](./tests/industries/ecommerce/advanced.test.ts)         | Validates 1,000 paid orders and runs their actions with stored rules. |        1.6 ms |

Measured with Bun 1.4.2 on an Apple M2, as the median of 201 runs. The actions of the advanced scenario call no real system, so its time is the cost of Rulix and of the validation. In a real store, the systems that the actions call decide how long an order takes: actions run one at a time.

#### What these scenarios show

- **Choose how to treat missing data.** A missing fact never matches, so `notIn` does not catch an unknown card country, while `not` around `in` does. In a fraud check, use the second form.
- **Text comparisons are case-sensitive.** A coupon typed as `double` is not `DOUBLE`. Normalize text in your Zod schema, before the rules read it.
- **A failed action stops the ones after it, and nothing is undone.** To retry an order, make each action safe to repeat, for example by remembering what it has already done.
- **The strategy applies to the whole engine.** To run every matching rule but only one of two alternatives, give one rule the negated condition of the other, or use a second engine.
- **`explain` answers support questions.** It shows which rule sent an order to review and the value that it read.

## Contributing

Read the [contributing guide](./CONTRIBUTING.md) to set up the project, and the [security policy](./SECURITY.md) to report a vulnerability.

## License

[MIT](./LICENSE) © [Sebastian Marat Urdanegui Bisalaya](https://sebastianurdanegui.com)
