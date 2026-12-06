import { Hono } from "hono";
import { cors } from "hono/cors";
import { requestId } from "hono/request-id";
import { pinoLogger, type PinoLogger } from "hono-pino";
import type { Config } from "./config";
import { createLogger } from "./logger";
import type { AiClient } from "./ai/openai-client";
import { extractApplicationRoute } from "./routes/extract-application";
import { extractDocumentRoute } from "./routes/extract-document";
import { resultsRoute } from "./routes/results";
import { ResultStore } from "./store/result-store";

export function createApp(config: Config, logger = createLogger(config), aiClient?: AiClient) {
  const store = new ResultStore();
  const app = new Hono<{ Variables: { logger: PinoLogger } }>();

  // Structured request logs. Only method, path, status, time and error code: never bodies or values.
  app.use(requestId());
  app.use(
    pinoLogger({
      pino: logger,
      http: {
        onReqBindings: (c) => ({ req: { method: c.req.method, path: c.req.path } }),
        onResBindings: (c) => ({ res: { status: c.res.status } }),
        onResMessage: () => "request completed",
      },
    }),
  );

  // Lets the frontend (a different origin) call the API from the browser.
  app.use("/api/*", cors({ origin: config.CORS_ORIGIN, allowMethods: ["GET", "POST"], allowHeaders: ["Content-Type"] }));

  app.get("/api/v1/health", (c) => c.json({ status: "ok" }));
  app.route("/api/v1/extract/application", extractApplicationRoute(config));
  // After the application route: Hono matches in order, so /extract/application is not taken by :docType.
  app.route("/api/v1/extract", extractDocumentRoute(config, store, aiClient));
  app.route("/api/v1/results", resultsRoute(store));

  app.onError((error, c) => {
    c.var.logger.error({ error_code: "internal_error", error_name: error.name }, "unhandled error");
    return c.json({ error: { code: "internal_error", message: "Something went wrong while processing the request." } }, 500);
  });

  return app;
}
