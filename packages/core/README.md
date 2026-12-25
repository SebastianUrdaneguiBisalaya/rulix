# @rulix/core

Project-agnostic rules engine for TypeScript.

This package is part of [Rulix](https://github.com/SebastianUrdaneguiBisalaya/rulix#readme), a project-agnostic rules engine for TypeScript.

## Installation

```bash
npm install @rulix/core
```

## Usage

```ts
import { createEngine } from "@rulix/core";

const engine = createEngine({
  rules: [
    {
      id: "free-shipping",
      when: { fact: "cart.total", operator: "greaterThan", value: 50 },
      then: { type: "free-shipping" },
    },
  ],
});

console.log(engine.evaluate({ cart: { total: 80 } }).outcomes.length); // 1
```

See the [main README](https://github.com/SebastianUrdaneguiBisalaya/rulix#readme) for the full API and more examples.
