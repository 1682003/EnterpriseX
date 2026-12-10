import { workflowsRouter } from "./routes/workflows";
import { integrationsRouter } from "./routes/integrations";
import { financeRouter } from "./routes/finance";
import { inventoryRouter } from "./routes/inventory";
import { salesRouter } from "./routes/sales";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import pinoHttp from "pino-http";
import { UserRole } from "@prisma/client";

import { env } from "./config/env";
import { requestIdMiddleware } from "./middleware/request-id";
import {
  errorHandler,
  notFoundHandler
} from "./middleware/error-handler";

import { healthRouter } from "./routes/health";
import { metricsMiddleware, metricsRouter } from "./middleware/metrics";
import { aiRouter } from "./routes/ai";
import { authRouter } from "./routes/auth";
import {
  requireAuth,
  requireRoles
} from "./middleware/auth";

export const app = express();

app.disable("x-powered-by");

app.use(helmet());

app.use(cors({
  origin: env.CORS_ORIGIN.split(",").map(value => value.trim()),
  credentials: true
}));

app.use(express.json({
  limit: "1mb"
}));

app.use(requestIdMiddleware);
app.use(metricsMiddleware);

app.use(pinoHttp({
  level: env.NODE_ENV === "production" ? "info" : "debug",
  redact: [
    "req.headers.authorization",
    "req.headers.cookie",
    "req.headers.x-bootstrap-secret",
    "req.body.password",
    "req.body.refreshToken"
  ]
}));

const prefix = env.API_PREFIX;

app.use(`${prefix}/health`, healthRouter);
app.use(`${prefix}/metrics`, metricsRouter);

app.use(`${prefix}/auth`, authRouter);

app.use(
  `${prefix}/ai`,
  requireAuth,
  requireRoles(
    UserRole.ADMIN,
    UserRole.FINANCE_OFFICER,
    UserRole.PROCUREMENT_OFFICER,
    UserRole.WAREHOUSE_OPERATOR,
    UserRole.SALES_USER,
    UserRole.DEPARTMENT_MANAGER
  ),
  aiRouter
);
app.use(`${prefix}/workflows`, workflowsRouter);
app.use(`${prefix}/integrations`, integrationsRouter);
app.use(`${prefix}/finance`, financeRouter);
app.use(`${prefix}/inventory`, inventoryRouter);
app.use(`${prefix}/sales`, salesRouter);
app.use(notFoundHandler);

app.use(errorHandler);

