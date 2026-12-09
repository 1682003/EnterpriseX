import { app } from "./app";
import { env } from "./config/env";

const server = app.listen(env.PORT, () => {
  console.log(
    `EnterpriseX API listening on http://localhost:${env.PORT}`
  );
});

function shutdown(signal: string) {
  console.log(`${signal} received. Shutting down API server.`);

  server.close(error => {
    if (error) {
      console.error("Shutdown failed:", error);
      process.exit(1);
    }

    process.exit(0);
  });
}

process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));
