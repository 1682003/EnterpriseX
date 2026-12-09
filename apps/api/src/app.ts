import express from "express";
import cors from "cors";
import helmet from "helmet";
import pinoHttp from "pino-http";

import { env } from "./config/env";
import { requestIdMiddleware } from "./middleware/request-id";
import {
  errorHandler,
  notFoundHandler
} from "./middleware/error-handler";

import { healthRouter } from "./routes/health";
import { aiRouter } from "./routes/ai";

export const app = express();

app.disable("x-powered-by");

app.use(helmet());

app.use(cors({
  origin: env.CORS_ORIGIN.split(",").map(value => value.trim()),
  credentials: true
}));

app.use(express.json({ limit: "1mb" }));

app.use(requestIdMiddleware);

app.use(pinoHttp({
  level: env.NODE_ENV === "production" ? "info" : "debug"
}));

const prefix = env.API_PREFIX;

app.use(`${prefix}/health`, healthRouter);
app.use(`${prefix}/ai`, aiRouter);

app.use(notFoundHandler);
app.use(errorHandler);
