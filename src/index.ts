import { createApp } from "./app";
import { loadConfig } from "./config";
import { createLogger } from "./logger";

const config = loadConfig(process.env);
const logger = createLogger(config);
const server = Bun.serve({ port: config.PORT, fetch: createApp(config, logger).fetch });
logger.info({ port: server.port }, "server started");

// Finish in-flight requests before exiting.
async function shutdown(signal: string) {
  logger.info({ signal }, "shutting down");
  await server.stop();
  process.exit(0);
}
process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));
