# EnterpriseX Deployment Runbook

## Deployment scope

This repository currently provides a Docker Compose deployment for a single host.
It is not evidence of a completed public cloud deployment or public HTTPS configuration.

## Services

| Service | Host endpoint |
|---|---|
| Frontend | http://localhost:3300 |
| API | http://localhost:4401 |
| Reporting | http://localhost:8011 |
| Prometheus | http://localhost:9090 |
| PostgreSQL | localhost:55432 |

All published service ports are restricted to localhost. Use a properly configured reverse proxy with TLS and authentication before exposing the application externally.

## Configuration and secrets

- Never commit .env or apps/api/.env.
- Keep JWT_SECRET private and at least 32 characters long.
- Use a strong unique POSTGRES_PASSWORD for a new production database.
- Configure INTEGRATION_WEBHOOK_SECRET where webhook verification is enabled.
- Configure CORS_ORIGIN with the actual trusted frontend origin.
- Do not reuse development credentials in production.

Important: changing POSTGRES_PASSWORD in Compose does not rotate the password inside an already initialized PostgreSQL volume. Rotate the database role password deliberately before changing the application connection string.

## Start and validate

```powershell
docker compose config --quiet
docker compose up -d --build
docker compose ps
docker compose exec -T postgres pg_isready -U enterprisex -d enterprisex
docker compose exec -T api npx prisma migrate status
```

## Health checks

- API liveness: /api/v1/health/live
- API readiness: /api/v1/health/ready
- Reporting: /health
- Prometheus: /-/healthy
- Frontend: /

## Database migrations

The API container runs Prisma migrate deploy during startup. Review migration SQL and take a verified backup before deploying schema changes.

```powershell
docker compose exec -T api npx prisma migrate status
```

Do not use prisma migrate reset against a database containing required data.

## Backup

```powershell
.\scripts\deployment\backup-database.ps1
```

Backups are written under .\backups. Store a separate encrypted copy outside the deployment host. A backup on the same disk is not disaster recovery.

## Restore verification

```powershell
.\scripts\deployment\test-restore.ps1 -BackupPath .\backups\YOUR_BACKUP.dump
```

This restores into a temporary database and removes that test database after verification.

## Restore existing database

Take a fresh backup first. Confirm the target database and maintenance window before running:

```powershell
.\scripts\deployment\restore-database.ps1 -BackupPath .\backups\YOUR_BACKUP.dump -ConfirmRestore
```

This operation can replace existing database objects.

## Monitoring

- Prometheus is available on localhost:9090.
- API and Reporting expose their existing metrics endpoints.
- Check Prometheus targets and container health after deployment.
- Review application logs for failed requests, database errors and AI-provider failures.

## Rollback

1. Stop traffic through the reverse proxy, if configured.
2. Preserve logs and the current database backup.
3. Re-deploy the previous verified application image.
4. Restore the database only when the migration/data recovery plan requires it.
5. Re-run health checks and Prisma migration status.

Never delete PostgreSQL or Prometheus volumes as a rollback strategy.
