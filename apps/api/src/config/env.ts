import dotenv from "dotenv";
import { z } from "zod";

dotenv.config();

const environmentSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().default(4000),
  API_PREFIX: z.string().default("/api/v1"),
  CORS_ORIGIN: z.string().default("http://localhost:3000"),

  AI_PROVIDER: z.enum(["mock"]).default("mock"),
  AI_MODEL: z.string().default("enterprisex-demo"),
  AI_TIMEOUT_MS: z.coerce.number().positive().default(10000),

  JWT_SECRET: z.string().min(32),
  BOOTSTRAP_SECRET: z.string().min(24).optional()
});

const parsed = environmentSchema.safeParse(process.env);

if (!parsed.success) {
  throw new Error(
    `Invalid environment configuration: ${parsed.error.message}`
  );
}

export const env = parsed.data;
