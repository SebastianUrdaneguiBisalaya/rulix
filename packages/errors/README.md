# @rulix/errors

Typed errors shared by every Rulix package.

This package is part of [Rulix](https://github.com/SebastianUrdaneguiBisalaya/rulix#readme), a project-agnostic rules engine for TypeScript.

## Installation

```bash
npm install @rulix/errors
```

## Usage

```ts
import { RulixError } from "@rulix/errors";

const error = new RulixError("Something failed", { code: "INVALID_RULE" });

console.log(error.code); // INVALID_RULE
```

See the [main README](https://github.com/SebastianUrdaneguiBisalaya/rulix#readme) for the full API and more examples.
