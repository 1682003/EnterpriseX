# EnterpriseX - Observability and Monitoring

## Monitoring components

- API metrics: `/api/v1/metrics`
- Reporting metrics: `/metrics`
- Prometheus UI: `http://localhost:9090`
- Prometheus scrape interval: 15 seconds
- Prometheus retention: 15 days

## API metrics

- `enterprisex_process_uptime_seconds`: API process uptime.
- `enterprisex_http_requests_total`: completed API requests by method, route and status.
- `enterprisex_http_request_duration_seconds`: API request duration histogram.

## Reporting metrics

- `enterprisex_reporting_http_requests_total`: completed reporting requests.
- `enterprisex_reporting_http_request_duration_seconds`: reporting request duration histogram.

## Prometheus targets

- `enterprisex-api`: API container on port 4001.
- `enterprisex-reporting`: reporting container on port 8011.
- `prometheus`: Prometheus self-monitoring.

## Request correlation

The API generates an `X-Request-ID` response header. The API request logger uses Pino HTTP structured logging and redacts authorization, cookie, bootstrap-secret, password and refresh-token fields.

## Start monitoring

From the repository root:

```powershell
docker compose up -d prometheus
```

When application code or dependencies change, rebuild only the affected services:

```powershell
docker compose up -d --build api reporting prometheus
```

## Important security note

Prometheus is bound to localhost on port 9090. The metrics endpoints expose operational metadata and should be restricted to trusted internal monitoring networks in a production deployment. Do not expose Prometheus publicly without authentication and network controls.

## Scope and limitations

These metrics are in-memory application metrics. They reset when their application process restarts. Prometheus stores scraped time-series data in its own persistent Docker volume. This setup does not yet provide alert routing, Grafana dashboards, distributed tracing or centralized log storage.
