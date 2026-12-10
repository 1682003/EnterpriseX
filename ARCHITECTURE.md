    Reporting --> Prometheus
Set-Location E:\EnterpriseX

@'
# EnterpriseX — System Architecture

## Architecture Overview

EnterpriseX is a modular multi-tenant ERP platform.

### Components
- Next.js frontend
- Express API
- PostgreSQL database
- Reporting service
- Prometheus monitoring

### Local Services
- Web: http://localhost:3300
- API: http://localhost:4401
- PostgreSQL: localhost:55432
- Reporting: http://localhost:8011
- Prometheus: http://localhost:9090

### Backend
The API provides authentication, AI, workflow, health and integration routes.

### Database
PostgreSQL is accessed through Prisma ORM. Organization-scoped records support multi-tenant operations.

### Monitoring
Prometheus collects API and reporting metrics.

### Security
Implemented controls include authentication middleware, role checks, request validation, Helmet, CORS and request ID logging.

### Deployment Boundary
The current deployment is local Docker Compose. Public cloud deployment and production HTTPS have not been verified.

### Integration Limitations
Email and vendor synchronization currently use mock implementations. Accounting CSV validation does not automatically post journal entries.
