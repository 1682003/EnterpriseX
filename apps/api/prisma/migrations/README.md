# Prisma Migrations

This directory stores version-controlled database migrations.

1. Update schema.prisma.
2. Generate a descriptive migration.
3. Review generated SQL.
4. Commit schema and migration together.
5. Validate before deployment.
6. Never modify migrations already applied to shared environments.

Run these commands from apps/api:

npx prisma validate
npx prisma migrate status
npx prisma migrate deploy
