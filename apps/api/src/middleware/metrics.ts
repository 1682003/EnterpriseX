import { Router } from "express";
import type { Request, Response, NextFunction } from "express";

const startedAt = Date.now();
const requestCounts = new Map<string, number>();
const durationBuckets = [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5];
const durationCounts = new Map<number, number>();
let durationSum = 0;
let durationCount = 0;

function escapeLabel(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/"/g, "\\\"").replace(/\n/g, "\\n");
}

function routeLabel(req: Request): string {
  const route = req.route?.path;
  if (typeof route === "string") return `${req.baseUrl}${route}`;
  if (req.path === "/metrics") return "/metrics";
  if (req.path === "/health/live") return "/health/live";
  if (req.path === "/health/ready") return "/health/ready";
  return "unmatched";
}

export function metricsMiddleware(req: Request, res: Response, next: NextFunction) {
  const start = process.hrtime.bigint();
  res.on("finish", () => {
    if (req.path.endsWith("/metrics")) return;
    const method = req.method;
    const route = routeLabel(req);
    const status = String(res.statusCode);
    const key = `${method}|${route}|${status}`;
    requestCounts.set(key, (requestCounts.get(key) ?? 0) + 1);
    const seconds = Number(process.hrtime.bigint() - start) / 1e9;
    durationSum += seconds;
    durationCount += 1;
    for (const bucket of durationBuckets) {
      if (seconds <= bucket) durationCounts.set(bucket, (durationCounts.get(bucket) ?? 0) + 1);
    }
  });
  next();
}

export function renderMetrics(): string {
  const lines: string[] = [];
  lines.push("# HELP enterprisex_process_uptime_seconds Process uptime in seconds.");
  lines.push("# TYPE enterprisex_process_uptime_seconds gauge");
  lines.push(`enterprisex_process_uptime_seconds ${(Date.now() - startedAt) / 1000}`);
  lines.push("# HELP enterprisex_http_requests_total Total completed HTTP requests.");
  lines.push("# TYPE enterprisex_http_requests_total counter");
  for (const [key, count] of requestCounts) {
    const [method, route, status] = key.split("|");
    lines.push(`enterprisex_http_requests_total{method="${escapeLabel(method)}",route="${escapeLabel(route)}",status="${escapeLabel(status)}"} ${count}`);
  }
  lines.push("# HELP enterprisex_http_request_duration_seconds HTTP request duration in seconds.");
  lines.push("# TYPE enterprisex_http_request_duration_seconds histogram");
  for (const bucket of durationBuckets) {
    lines.push(`enterprisex_http_request_duration_seconds_bucket{le="${bucket}"} ${durationCounts.get(bucket) ?? 0}`);
  }
  lines.push(`enterprisex_http_request_duration_seconds_bucket{le="+Inf"} ${durationCount}`);
  lines.push(`enterprisex_http_request_duration_seconds_sum ${durationSum}`);
  lines.push(`enterprisex_http_request_duration_seconds_count ${durationCount}`);
  return `${lines.join("\n")}\n`;
}

export const metricsRouter = Router();
metricsRouter.get("/", (_req, res) => {
  res.setHeader("Content-Type", "text/plain; version=0.0.4; charset=utf-8");
  res.status(200).send(renderMetrics());
});
