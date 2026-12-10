# Contributing to EnterpriseX

## Development workflow

1. Start from the latest main branch.
2. Create a dedicated feature or fix branch.
3. Keep each commit focused and meaningful.
4. Add or update automated tests for relevant changes.
5. Open a pull request for review.
6. Resolve review comments before merging.
7. Never commit secrets, local environment files, generated builds, or database dumps.

## Branch naming

Use the following conventions:

- feature/<short-description>
- fix/<short-description>
- security/<short-description>
- docs/<short-description>
- assessment/<number>-<short-description>

Examples:

- feature/vendor-payment-terms
- fix/invoice-validation
- assessment/10-git-collaboration

## Commit message convention

Use:

type(scope): short description

Allowed types:

- feat
- fix
- docs
- test
- refactor
- build
- ci
- security
- chore

Examples:

feat(procurement): add purchase order validation
fix(auth): reject inactive user sessions
test(integrations): verify webhook deduplication
docs(database): document migration review process

## Pull request requirements

Every pull request must:

- Explain the change and its purpose.
- Identify affected modules and API contracts.
- Include test evidence.
- Include screenshots or API examples for user-facing changes.
- Explain database migration impact.
- Identify security and backward-compatibility risks.
- Receive the required review before merging.

## Database migration rules

- Never edit a migration already applied to a shared database.
- Generate a new migration for every schema change.
- Review generated SQL before applying it.
- Preserve existing records unless a reviewed data migration explicitly changes them.
- Consider indexes, foreign keys, constraints, locks, and deployment order.
- Test migrations against a disposable database before production deployment.

## Security

- Never commit .env files or credentials.
- Use synthetic data in development and tests.
- Enforce authorization on the server.
- Do not log passwords, access tokens, secrets, or sensitive financial data.
