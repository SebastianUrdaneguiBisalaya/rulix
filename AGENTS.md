# Rulix

Rulix is a project-agnostic rules engine SDK for TypeScript. Rules are plain JSON data, extended with custom operators and actions written in TypeScript. It is a Bun monorepo published as `@rulix/*` packages.

## Structure

- `packages/errors`: `RulixError` and every error derived from it.
- `packages/core`: the engine. It must not depend on Zod.
- `packages/validation`: Zod schemas for rules and data.
- `packages/*/tests`: unit tests of each package.
- `tests/`: integration tests and industry examples (basic, intermediate, advanced).
- `benchmarks/`: performance measurements. Explain their findings, and those of the industry tests, in `README.md`.

## Commands

- `bun install`: install dependencies, only in the root `node_modules`.
- `bun run format`: format with Oxfmt. `bun run format:check` only checks.
- `bun run lint`: lint with Oxlint. `bun run lint:fix` applies fixes.
- `bun run typecheck`: check types with `tsc`.
- `bun run build`: build ESM, CommonJS and type declarations into `dist`.
- `bun run test`: run all tests. Build first; the integration tests load `dist`.
- `bun run bench`: measure engine creation and evaluation. It is not part of `check`.
- `bun run check`: run everything above. It must pass before every commit.
- `bun run changeset`: describe a user-facing change for the changelog.

Bun runs these tools but has no linter, formatter or type checker of its own.

## Design rules

- Keep it robust but simple: a small public API, defined failure cases and no options nobody asked for.
- Stay agnostic: no database, network, file system, framework or runtime-specific APIs in `packages/*/src`. Callers load rules and data and pass them in.
- Keep evaluation deterministic. Never mutate the caller's input.
- Never use `eval`, `new Function` or any other way to run code from rule data.
- Rules must survive `JSON.stringify` and `JSON.parse`. Custom code is registered by name.
- Prepare work once when the engine is created; keep evaluation fast and measure before optimizing.

## TypeScript rules

- Never write `any`, `unknown` or `never`. Use precise types, generics or a JSON value type.
- No non-null assertions, and no casts or lint suppressions to silence an error.
- Prefer functions over classes. Classes are only for errors that extend `Error`.
- Use named exports and `import type`. No default exports, except in config files.
- Export only the public API from `src/index.ts`, with explicit types.
- Mark public properties and array parameters `readonly`.
- Throw a `RulixError` with a stable `code`; never throw strings or a plain `Error`.
- Every `tsconfig.json` extends `tsconfig.base.json`.
- Add runtime dependencies only when there is no reasonable alternative.
- Pin third-party dependencies to exact versions. `bunfig.toml` does this and skips versions published less than 7 days ago; do not bypass it. Only `peerDependencies` use ranges.

## Documentation and tests

- Write code, comments, documentation, issues and pull requests in English.
- Give every public export a JSDoc comment, with an `@example` when usage is not obvious.
- Cover each behavior change with tests, including its failure cases.
- Start every industry test in `tests/industries` with a comment that explains the real-world problem, the rules that apply and the result it expects.
- Follow semantic versioning and add a changeset for each user-facing change. Do not edit `CHANGELOG.md` by hand.

## GitHub

- For every issue, commit or pull request, use the `github` skill installed in this repository (`.claude/skills/github` or `.agents/skills/github`).
