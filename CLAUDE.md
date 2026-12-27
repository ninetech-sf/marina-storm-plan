# Holdfast: guide for Claude Code

@AGENTS.md

Hurricane plans for marinas, on AWS Amplify Gen 3 (`amplify.jsonc`, `aws amplifygen3`). [README.md](README.md) says what it does and how it is built; [SECURITY.md](SECURITY.md) lists each risk with its test.

## Rules
- **Free plan only.** Before turning anything on in AWS, check that it costs nothing. If it costs, or you cannot tell, stop and ask.
- **Production needs a person's yes, every time.** Merging to `main` deploys nothing: deploys are run by hand, preview first.
- Never replace or delete a resource that holds data. Count marinas, boats and plans before and after each production deploy.
- This repository is public: no secrets, personal details, or descriptions of a weakness that production still has.
- Test accounts use `@example.com`, and you delete the ones you create.

## Commands
- Local stack: `aws amplifygen3 local run`. The database tests need it running.
- Before each commit: `npm test`, `npm run test:db`, `npm run typecheck`, `npm run lint`.
- Deploy: `aws amplifygen3 deploy --env preview`, then `--env production` once approved.
- The app's AWS permissions: `infra/app-role.json`, applied with `infra/app-role.sh <environment>`. Run it for every new environment: Amplify creates each one with a much wider role.
- Alarms and the cost warning: `infra/alerts.sh <email>`. Keep the address out of the repository.

## Easy to get wrong
- Rules live in Postgres. Browsers cannot write to tables: every change goes through a function that checks it again, with a test in `tests/db/`.
- Never edit a migration that has been applied, not even a comment: its checksum is recorded. Add a new one.
- The `auth` schema cannot be changed by migrations.
- An environment's `auth` block in `amplify.jsonc` replaces the shared one, so a change goes in all three.
- A read through the data API may touch at most two related tables (`TOO_MANY_TABLES`).
- Scripts run only with the visit's nonce, set in `src/proxy.ts`, so every page is rendered on each visit.
- After a deploy, a returning visitor stays on the version they opened for up to 24 hours. Check with a fresh browser session.
- Text goes in all five files of `src/i18n/`. AWS allows its names as plain text, not its logos.
- Owner and crew pages must keep working without signal.
