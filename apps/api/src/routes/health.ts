import { Router } from "express";
import { env } from "../config/env";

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

healthRouter.get("/ready", (_req, res) => {
  res.status(200).json({
    success: true,
    data: {
      status: "ready",
      service: "enterprisex-api",
      environment: env.NODE_ENV,
      checks: {
        configuration: "passed",
        database: "not-integrated-yet",
        redis: "not-integrated-yet"
      }
    }
  });
});
