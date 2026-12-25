# Contributing to Rulix

Thank you for your interest in Rulix. By taking part, you agree to follow the [Code of Conduct](./CODE_OF_CONDUCT.md). Report vulnerabilities as described in the [security policy](./SECURITY.md), not in public issues.

## Setup

You need [Bun](https://bun.com) 1.4.2 or later and [Node.js](https://nodejs.org) 24, which the integration tests use to load the built packages.

```bash
git clone https://github.com/SebastianUrdaneguiBisalaya/rulix.git
cd rulix
bun install
bun run check
```

The commands, project structure and coding rules are in [AGENTS.md](./AGENTS.md). They apply to people and coding agents alike.

## Making a change

1. Open an issue, or pick an existing one, before you start.
2. Create a branch from `main` named `type/<issue-number>-short-title`, for example `feat/12-add-operator`.
3. Make the change and add tests for it.
4. If users of a package will notice the change, run `bun run changeset` and commit the generated file.
5. Run `bun run check`.
6. Commit with the `type(scope): subject` format, for example `feat(core): add between operator`.
7. Open a pull request to `main` that ends with `Closes #<issue-number>`.

## Releasing

This section is for maintainers. All packages share one version.

1. On a branch, run `GITHUB_TOKEN=<token> bun run version-packages`. It applies the pending changesets, updates each `CHANGELOG.md` and bumps the versions. The token only lets Changesets read pull request details from GitHub.
2. Open a pull request with the result and merge it.
3. Tag the merged commit and push the tag:

   ```bash
   git checkout main
   git pull origin main
   git tag v0.1.0
   git push origin v0.1.0
   ```

The [release workflow](./.github/workflows/release.yml) then checks the tag, publishes the packages to npm and creates the GitHub release.

### First-time npm setup

Publishing uses [npm trusted publishing](https://docs.npmjs.com/trusted-publishers), so there is no npm token in the repository. It is configured in the settings of each package, so each package must first exist on npm:

1. Create the `rulix` organization on npm.
2. Publish a first version of each package by hand, from a tarball created with `bun pm pack`.
3. In the settings of each package, add a GitHub Actions trusted publisher with user `SebastianUrdaneguiBisalaya`, repository `rulix` and workflow `release.yml`, and allow `npm publish`.
4. Release a new version through the workflow within two days. npm expires a trusted publisher that has not been used by then.
