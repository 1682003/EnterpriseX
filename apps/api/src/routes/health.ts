import { Router } from "express";
import { env } from "../config/env";
import { prisma } from "../lib/prisma";

export const healthRouter = Router();

healthRouter.get("/live", (_req, res) => {
  res.status(200).json({
    success: true,
    data: {
      status: "alive",
      service: "enterprisex-api",
      timestamp: new Date().toISOString()
    }
  });
});

healthRouter.get("/ready", async (_req, res) => {
  let database = "disconnected";

  try {
    await prisma.$queryRaw`SELECT 1`;
    database = "connected";
  } catch {
    database = "disconnected";
  }

  const ready = database === "connected";

  return res.status(ready ? 200 : 503).json({
    success: ready,
    data: {
      status: ready ? "ready" : "not_ready",
      service: "enterprisex-api",
      environment: env.NODE_ENV,
      checks: {
        configuration: "passed",
        database,
        redis: "not_configured"
      }
    }
  });
});
