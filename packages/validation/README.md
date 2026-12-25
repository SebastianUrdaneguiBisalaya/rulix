# @rulix/validation

Zod validation for Rulix rules and data.

This package is part of [Rulix](https://github.com/SebastianUrdaneguiBisalaya/rulix#readme), a project-agnostic rules engine for TypeScript.

## Installation

```bash
npm install @rulix/validation zod
```

## Usage

```ts
import { z } from "zod";

import { parseFacts, parseRules } from "@rulix/validation";

const rules = parseRules([
  {
    id: "adult",
    when: { fact: "age", operator: "greaterThanOrEqual", value: 18 },
    then: { type: "allow" },
  },
]);
const facts = parseFacts(z.object({ age: z.number() }), { age: 30 });

console.log(rules.length, facts.age); // 1 30
```

See the [main README](https://github.com/SebastianUrdaneguiBisalaya/rulix#readme) for the full API and more examples.
