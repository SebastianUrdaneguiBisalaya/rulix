# Rulix

[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](./LICENSE)

A project-agnostic rules engine for TypeScript. Keep business decisions as data, and evaluate them anywhere JavaScript runs.

> [!IMPORTANT]
> The packages are not on npm yet.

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

Rulix needs Node.js 20 or later, or another runtime with ES2022.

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

A condition compares a fact with a `value`, and conditions nest in `all`, `any` and `not`. Rules can also say:

| To express                             | Write                                                                   |
| -------------------------------------- | ----------------------------------------------------------------------- |
| An item of a list meets a condition    | `{ "some": "cart.lines", "where": { ... } }`, with paths from each item |
| Every item meets it, and there is one  | `{ "every": "members", "where": { ... } }`                              |
| A date or time before or after another | `{ "fact": "at", "operator": "before", "value": "18:00" }`              |
| One fact against another               | `{ "fact": "total", "operator": "greaterThan", "valueFrom": "budget" }` |
| Text in upper or lower case            | `"ignoreCase": true` in the comparison                                  |
| A text has a whole word, or a phrase   | `{ "fact": "text", "operator": "containsWord", "value": "down" }`       |
| A fact is present, or absent           | `{ "fact": "coupon", "operator": "exists", "value": true }`, or `false` |
| Only one of several rules should apply | The same `"group"` in those rules: the first match counts               |

## Examples

Each example is complete: copy it into a file and run it.

### Basic: a supermarket discount

Give 10% off purchases of 100 or more.

```ts
import { createEngine } from "@rulix/core";

const engine = createEngine({
  rules: [
    {
      id: "ten-percent-off",
      when: { fact: "cart.total", operator: "greaterThanOrEqual", value: 100 },
      then: { type: "discount", params: { percent: 10 } },
    },
  ],
});

const { outcomes } = engine.evaluate({ cart: { total: 120 } });
console.log(JSON.stringify(outcomes));
// [{"type":"discount","params":{"percent":10},"ruleId":"ten-percent-off"}]
```

### Intermediate: support ticket routing

Combine conditions and use priorities. With the `first` strategy, only the first match applies.

```ts
import { createEngine } from "@rulix/core";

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
      when: { fact: "ticket.status", operator: "equal", value: "open" },
      then: { type: "assign", params: { team: "support", responseMinutes: 480 } },
    },
  ],
});

const { outcomes } = engine.evaluate({
  customer: { plan: "enterprise" },
  ticket: { severity: "high", status: "open" },
});
console.log(outcomes[0]?.ruleId); // enterprise-outage
```

### Advanced: public benefit eligibility

Load rules from your own storage, validate them, nest conditions, add a custom operator, run an action and ask why a rule matched.

```ts
import { createEngine } from "@rulix/core";
import { parseRules } from "@rulix/validation";

// Stands for your own code: a database query, a file, an API call.
const loadRules = async (): Promise<string> =>
  JSON.stringify([
    {
      id: "eligible-household",
      when: {
        all: [
          { fact: "applicant.region", operator: "inRegion", value: "PE" },
          {
            any: [
              { fact: "household.income", operator: "lessThan", value: 1500 },
              { fact: "household.dependents", operator: "greaterThanOrEqual", value: 3 },
            ],
          },
          { not: { fact: "applicant.hasActiveBenefit", operator: "equal", value: true } },
        ],
      },
      then: { type: "approve", params: { program: "housing" } },
    },
  ]);

const engine = createEngine({
  rules: parseRules(JSON.parse(await loadRules())),
  operators: {
    inRegion: (actual, expected) =>
      typeof actual === "string" &&
      typeof expected === "string" &&
      actual.startsWith(`${expected}-`),
  },
  actions: {
    approve: ({ ruleId }) => {
      console.log(`approved by ${ruleId}`);
    },
  },
});

const facts = {
  applicant: { region: "PE-LIM", hasActiveBenefit: false },
  household: { income: 1200, dependents: 1 },
};

await engine.run(facts); // approved by eligible-household

const { explanation } = engine.explain(facts, { omitFactValues: true });
console.log(explanation[0]?.matched); // true
```

## API

`createEngine` comes from `@rulix/core`. It checks the rules once and takes:

| Option               | Purpose                                                             |
| -------------------- | ------------------------------------------------------------------- |
| `rules`              | The rules. Required.                                                |
| `strategy`           | `all` (default) or `first`.                                         |
| `operators`          | Your own operators, by name. They cannot reuse a built-in name.     |
| `actions`            | Functions that `run` calls, named after the `type` of an outcome.   |
| `allowUnusedActions` | Accept actions that no rule uses. By default they are rejected.     |
| `requireActions`     | Reject a rule whose outcome type has no action. `false` by default. |

| Engine method              | Result                                                                                       |
| -------------------------- | -------------------------------------------------------------------------------------------- |
| `evaluate(facts)`          | `{ outcomes }`, by priority. No action runs.                                                 |
| `run(facts, options?)`     | A promise of the same result, after running the actions one at a time. Takes `skipRuleIds`.  |
| `explain(facts, options?)` | `{ outcomes, explanation }`: why each evaluated rule matched or not. Takes `omitFactValues`. |

A rule has an `id`, a `when` condition, a `then` outcome with a `type` and optional `params`, and optionally a `priority` (higher first, `0` by default) and a `group`. A fact path is a list of keys separated by dots, such as `cart.lines.0.sku`; `readFact` reads one in your own code.

### Built-in operators

| Operators                                                          | Compare                                     |
| ------------------------------------------------------------------ | ------------------------------------------- |
| `equal`, `notEqual`                                                | Any JSON value, by content.                 |
| `greaterThan`, `greaterThanOrEqual`, `lessThan`, `lessThanOrEqual` | Two numbers or two texts.                   |
| `before`, `atOrBefore`, `after`, `atOrAfter`                       | Two dates, times, or dates with times.      |
| `in`, `notIn`                                                      | A fact with the items of a list.            |
| `contains`, `notContains`                                          | A list with an item, or a text with a part. |
| `containsWord`, `startsWith`, `endsWith`                           | A text.                                     |
| `exists`                                                           | Whether a fact is present.                  |

A missing fact does not match, except with `notEqual`, `notIn` and `notContains`. Nothing is converted: `1` and `"1"` are different.

### Validation

`@rulix/validation` adds `parseRules`, which checks rules that come from outside, and `parseFacts(schema, input)`, which checks facts with your own Zod schema.

### Errors

Every failure extends `RulixError` and has a stable `code`.

| Error                   | Raised when                                                   |
| ----------------------- | ------------------------------------------------------------- |
| `InvalidRuleError`      | A rule cannot be used.                                        |
| `InvalidStrategyError`  | The strategy does not exist.                                  |
| `OperatorConflictError` | A custom operator has a built-in name.                        |
| `UnusedActionError`     | No rule uses the name of an action.                           |
| `InvalidDateTimeError`  | A fact cannot be compared as a date or time.                  |
| `ActionFailedError`     | An action fails. `completedRuleIds` lists the finished rules. |
| `RulesValidationError`  | `parseRules` rejects the rules. See `issues`.                 |
| `FactsValidationError`  | `parseFacts` rejects the facts. See `issues`.                 |

An unknown operator or a bad fact path is reported when the engine is created, as an `InvalidRuleError` with the original error in `cause`.

## Performance

An engine does its expensive work once. `createEngine` checks every rule and turns it into functions, and `evaluate` only calls them. Create the engine when your rules change, and reuse it for every evaluation.

| Rule set | Rules | `createEngine` | `evaluate` |
| -------- | ----: | -------------: | ---------: |
| Small    |    10 |         7.5 µs |    0.66 µs |
| Medium   |   100 |          66 µs |      10 µs |
| Large    | 1,000 |         695 µs |     119 µs |

Measured with Bun 1.4.2 on an Apple M2 with macOS 27.0.1, from the TypeScript sources. Each figure is the median of seven runs of `bun run bench`. Node.js and browsers were not measured, and your figures will differ with your hardware, rules and facts.

Each rule has up to five comparisons in nested `all`, `any` and `not` groups. Two of every three rules match, and every evaluation returns all the matches.

### What the measurements show

- **Evaluation grows with the number of rules.** Every rule is evaluated, so the time grows roughly with the rules. In these sets, ten times as many rules took 12 to 15 times as long. One evaluation of 1,000 rules takes about 0.12 ms.
- **Creation costs six to twelve evaluations.** Creating a new engine for every request adds that cost to each one.
- **Order your conditions.** A group stops as soon as its result is known. Put the condition that most often settles it first.
- **The `first` strategy can do less work**, because it stops at the first match. These figures use `all`, the default.
- **`explain` costs more.** It records every condition it evaluates. On 1,000 rules it took about 195 µs, against 120 µs for `evaluate`, which does none of that work. Not copying objects made `explain` about a third faster than before.

### What was optimized

Profiling showed that evaluation spent its time reading facts and calling groups, and that creation spent part of its time on temporary arrays. Replacing those callbacks and arrays with plain loops changed the medians as follows. Creation has since become about 15% slower, because it checks more kinds of conditions and operators; evaluation is about the same:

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
| [Intermediate](./tests/industries/retail/intermediate.test.ts) | A checkout with 50 lines: legal limits, offers per line and per cart. |  9 to 10 µs |
| [Advanced](./tests/industries/retail/advanced.test.ts)         | Validates and reviews 5,000 perishable products with stored rules.    |      2.0 ms |

Measured with Bun 1.4.2 on an Apple M2, as the median of 201 runs. Times this short change between runs and machines.

#### What these scenarios show

- **Validation can cost more than the rules.** In the advanced scenario, checking the 5,000 records with `parseFacts` alone took about 1.1 ms, and evaluating them without it about 0.7 ms. Validate data that comes from outside, and do not validate the same record twice.
- **`some` answers whether, not which.** It finds whether any line of the cart has alcohol. An offer that needs an amount for each line, such as three for two, still needs an engine that evaluates each line.
- **`valueFrom` compares two facts.** A product is marked down when its days of stock are more than its days to expiry, without a custom operator.
- **Rules do not calculate, on purpose.** The application computes totals, days of stock and days to expiry. This keeps rules readable as data and evaluations repeatable, because they never read the clock.
- **Write money in cents.** Whole numbers avoid the rounding errors of decimals.
- **`requireActions` fits decisions that must be carried out.** A rule whose outcome type has no action then fails when the engine is created, not on the shop floor.

### Online store

| Scenario                                                          | What it does                                                          |   Median time |
| ----------------------------------------------------------------- | --------------------------------------------------------------------- | ------------: |
| [Basic](./tests/industries/ecommerce/basic.test.ts)               | Shipping options of one order.                                        | 0.5 to 0.7 µs |
| [Intermediate](./tests/industries/ecommerce/intermediate.test.ts) | Fraud screening of one order, with the `first` strategy.              | 0.6 to 0.8 µs |
| [Advanced](./tests/industries/ecommerce/advanced.test.ts)         | Validates 1,000 paid orders and runs their actions with stored rules. |        1.5 ms |

Measured with Bun 1.4.2 on an Apple M2, as the median of 201 runs. The actions of the advanced scenario call no real system, so its time is the cost of Rulix and of the validation. In a real store, the systems that the actions call decide how long an order takes: actions run one at a time.

#### What these scenarios show

- **A missing fact does not slip through `notIn`.** An order without a card country is reviewed, because `notIn` is the exact opposite of `in`. When a rule should apply only if a fact is present, add `exists`.
- **`ignoreCase` accepts what people type.** A coupon typed as `double` matches `DOUBLE`. Spaces are not ignored, so trim text in your Zod schema.
- **A failed action can be retried without repeating the others.** `ActionFailedError` lists the finished rules in `completedRuleIds`, and `run` skips them with `skipRuleIds`. Nothing is undone, and Rulix cannot know how far the failed action got. If your process can stop halfway, make each action safe to repeat.
- **`group` chooses between alternatives.** An order earns double or normal points, never both, while every other rule still applies.
- **`explain` answers support questions.** It shows which rule sent an order to review and the value that it read.

### Software support

| Scenario                                                          | What it does                                                              |   Median time |
| ----------------------------------------------------------------- | ------------------------------------------------------------------------- | ------------: |
| [Basic](./tests/industries/ticketing/basic.test.ts)               | Routes one ticket to a team, with the `first` strategy.                   | 0.3 to 0.5 µs |
| [Intermediate](./tests/industries/ticketing/intermediate.test.ts) | Urgency, labels and notices of one ticket, from a text of 550 characters. |        2.4 µs |
| [Advanced](./tests/industries/ticketing/advanced.test.ts)         | Validates and reviews 2,000 tickets with the rules of each company.       |        3.5 ms |

Measured with Bun 1.4.2 on an Apple M2, as the median of 201 runs. The actions of the advanced scenario call no real system.

#### What these scenarios show

- **`contains` finds letters, `containsWord` finds words.** `contains` finds `down` in "download", and would treat a question as an outage. Use `containsWord` for text that people write.
- **A custom operator can cost more than the rest of the rules.** This scenario first used its own word operator, which split the whole text each time, and took 6 to 7 µs. The built-in `containsWord` only looks around each place where the word appears. Measure your operators when the texts are long.
- **Validation grows with the data, not with the rules.** Each ticket has 10 messages, and all of them are checked. Without `parseFacts`, the advanced scenario took about 0.6 ms instead of 3.5 ms.
- **The engine remembers nothing.** A job that reviews the same ticket twice sends the same alert twice. Record what was done in the facts, such as `escalatedAt`, and check it with `exists`.
- **Use one engine per customer.** Each company has its own rules and shares the actions, with `allowUnusedActions`. `parseRules` sets aside a company whose rules have a mistake, says where it is, and the others keep working.
- **`some` checks one item at a time.** Its conditions must hold in the same message: a security label of an agent and another message of the customer do not add up.

### Government

| Scenario                                                           | What it does                                                     |   Median time |
| ------------------------------------------------------------------ | ---------------------------------------------------------------- | ------------: |
| [Basic](./tests/industries/government/basic.test.ts)               | Exemption from a procedure fee, with the `first` strategy.       | 0.3 to 0.7 µs |
| [Intermediate](./tests/industries/government/intermediate.test.ts) | A traffic fine under the law in force on the day of the offence. |          3 µs |
| [Advanced](./tests/industries/government/advanced.test.ts)         | Evaluates 1,000 applications for a housing subsidy.              |       0.14 ms |
| Advanced, explained                                                | The same applications with `explain`.                            |       0.41 ms |

Measured with Bun 1.4.2 on an Apple M2, as the median of 201 runs. The advanced times do not include validation.

#### What these scenarios show

- **Put the dates of a law in its rules.** A rule that compares the date of the offence applies the law that was in force then, and the same record always gets the same decision.
- **Use `before` and `after` for dates and times.** `lessThan` compares text, and reads `15/08/2026` as earlier than `2026-07-01`. `before`, `atOrBefore`, `after` and `atOrAfter` compare a date with a date (`2026-07-01`), a time with a time (`18:30`), or a date and time with another (`2026-07-01T18:30`). With `Z` or an offset on both sides they compare moments across time zones. A fact that cannot be compared raises `InvalidDateTimeError`. Reading the texts has a cost: the intermediate scenario takes 3 µs, against 1.3 µs when only dates without times were accepted.
- **`every` does not let missing data pass.** `{ "all": [] }` holds, and so does `not` around `some` for a missing list. `every` needs a list with items, so one rule rejects a household with an unverified member or with no members at all.
- **Store explanations without the facts.** `explain(facts, { omitFactValues: true })` leaves out every value read from the facts. It keeps the values written in the rules, the results and the position of each list item, which can still say something about a person.
- **Explain only what you must keep.** For 1,000 applications, `explain` took about 0.41 ms and `evaluate` about 0.14 ms.

## Contributing

Read the [contributing guide](./CONTRIBUTING.md) to set up the project, and the [security policy](./SECURITY.md) to report a vulnerability.

## License

[MIT](./LICENSE) © [Sebastian Marat Urdanegui Bisalaya](https://sebastianurdanegui.com)
