# Security Policy

## Supported versions

Security fixes are released for the latest published version of each `@rulix/*` package. Before version 1.0.0, a fix may require upgrading to a new minor version.

## Reporting a vulnerability

Please do not report vulnerabilities in public issues, discussions or pull requests.

Report them privately through [GitHub private vulnerability reporting](https://github.com/SebastianUrdaneguiBisalaya/rulix/security/advisories/new). Include:

- The affected package and version.
- What an attacker could do, and under which conditions.
- The smallest rule set and input that reproduce the problem.
- A suggested fix, if you have one.

The maintainer will confirm the report, keep you informed while it is investigated, and credit you in the advisory unless you prefer to stay anonymous. Please keep the details private until a fix is published.

## Scope

Reports of particular interest include:

- Running code through rule data.
- Prototype pollution or access to inherited properties through fact paths.
- Rules or input that make evaluation hang or use excessive memory.
- Problems in the release process or the published packages.

Rulix does not connect to databases or other services. The security of the storage and transport of your rules belongs to your application. Treat rules from untrusted sources as untrusted input and validate them before use.
