# Deployment Environment Configuration

The root .env.example is a reference template, not a production secret store.

For local development, the existing Compose default database password is retained for compatibility with the already initialized local database.

For a new production database:
1. Create a private root .env file from the template.
2. Set a unique high-entropy POSTGRES_PASSWORD.
3. Configure the API secrets in apps/api/.env.
4. Set the trusted CORS_ORIGIN.
5. Keep all secret files out of Git.

Do not change the password of an existing PostgreSQL volume only in the Compose environment. The actual database role password must be rotated in PostgreSQL first.
