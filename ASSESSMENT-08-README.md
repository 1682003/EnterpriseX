# EnterpriseX Assessment 08 — Integrations

## Implemented modules

### Email
- Mock provider with persisted delivery records.
- Organization-scoped delivery history.
- Failed delivery retry endpoint.
- This is a simulation, not actual email delivery.

### Documents
- Base64 JSON upload.
- PDF, PNG, JPEG, TXT and CSV allowlist.
- 650 KB maximum file size.
- SHA-256 checksum.
- Organization-scoped metadata and downloads.
- Local filesystem storage under apps/api/var/integration-documents.
- Production deployment should use private object storage.

### Vendor synchronization
- Read-only mock synchronization.
- Vendor sync history.
- Does not mutate vendor master records.
- Real external vendor credentials/API are not configured.

### Accounting
- Purchase order CSV export.
- CSV import validation and persistent import reports.
- Import does not post journal entries.
- Required CSV columns: externalReference, amount, currency.

### Webhooks
- HMAC-SHA256 signature verification.
- Organization-scoped event IDs.
- Database uniqueness prevents duplicate event insertion.
- Configure INTEGRATION_WEBHOOK_SECRET (minimum 24 characters).
- Signature is calculated over JSON.stringify(request body).

## API base
/api/v1/integrations

## Endpoints

| Method | Endpoint | Purpose |
|---|---|---|
| GET | /catalog | Integration catalog |
| POST | /email/send | Simulated email delivery |
| GET | /email/deliveries | Delivery history |
| POST | /email/:id/retry | Retry failed delivery |
| POST | /documents | Upload document |
| GET | /documents | List documents |
| GET | /documents/:id/download | Download document |
| POST | /vendors/sync | Simulated vendor sync |
| GET | /vendors/sync-history | Vendor sync history |
| GET | /accounting/export | Export purchase orders CSV |
| POST | /accounting/import | Validate accounting CSV |
| GET | /accounting/imports | Import history |
| POST | /webhooks/receive | Verify and receive webhook |
| GET | /webhooks/events | Webhook event history |

All routes require authentication. Additional role restrictions apply.

## Environment

Optional webhook secret:
INTEGRATION_WEBHOOK_SECRET=<minimum-24-character-secret>

## Limitations

- Email and vendor synchronization use mock providers.
- Documents use local disk, not cloud object storage.
- Accounting import validates and records reports; it does not post ledger entries.
- Webhook events are recorded after signature verification; downstream business-event processing is not implemented.
- Configure private persistent storage and external provider credentials before production use.
