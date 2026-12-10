import { app } from "./app";
import { env } from "./config/env";
import { prisma } from "./lib/prisma";

const server = app.listen(env.PORT, () => {
  console.log(
    `EnterpriseX API listening on http://localhost:${env.PORT}`
  );
});

let shuttingDown = false;

async function shutdown(signal: string) {
  if (shuttingDown) return;
  shuttingDown = true;

  console.log(`${signal} received. Starting graceful API shutdown.`);

  const forceExitTimer = setTimeout(() => {
    console.error("Graceful shutdown timed out. Closing remaining connections.");
    server.closeAllConnections?.();
    process.exit(1);
  }, 15000);

  forceExitTimer.unref();

  server.close(async error => {
    if (error) {
      console.error("HTTP server shutdown failed:", error);
      clearTimeout(forceExitTimer);
      process.exit(1);
      return;
    }

    try {
      await prisma.$disconnect();
      clearTimeout(forceExitTimer);
      console.log("API server and Prisma disconnected successfully.");
      process.exit(0);
    } catch (disconnectError) {
      console.error("Prisma disconnect failed:", disconnectError);
      clearTimeout(forceExitTimer);
      process.exit(1);
    }
  });

  // Stop waiting for idle keep-alive connections.
  server.closeIdleConnections?.();
}

process.once("SIGTERM", () => void shutdown("SIGTERM"));
process.once("SIGINT", () => void shutdown("SIGINT"));
