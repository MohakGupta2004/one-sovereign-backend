import { Hono, type Context } from "hono";
import { bodyLimit } from "hono/body-limit";
import type { PinoLogger } from "hono-pino";
import type { Config } from "../config";
import { DocumentRegistry } from "../extraction/document-registry";
import { SuccessResponseSchema } from "../schemas/application";

const MESSAGES = {
  missing_file: "The request body is empty. Send the PDF file as the raw request body.",
  invalid_file_type: "The request body is not a PDF file.",
  file_too_large: "The file is too large.",
  could_not_parse: "The document could not be read as a supported application form.",
  no_applicant_found: "No applicant name was found on the application.",
  net_worth_incomplete: "Net worth needs values that are missing or unreadable.",
};

type ErrorCode = keyof typeof MESSAGES;
type Env = { Variables: { logger: PinoLogger } };

function fail(c: Context<Env>, code: ErrorCode, status: 400 | 413 | 422, extra = {}) {
  c.var.logger.assign({ error_code: code });
  return c.json({ error: { code, message: MESSAGES[code] }, ...extra }, status);
}

export function extractApplicationRoute(config: Config) {
  const registry = new DocumentRegistry();

  return new Hono<Env>().post(
    "/",
    bodyLimit({ maxSize: config.MAX_FILE_MB * 1024 * 1024, onError: (c) => fail(c as Context<Env>, "file_too_large", 413) }),
    async (c) => {
      const bytes = new Uint8Array(await c.req.arrayBuffer());
      if (bytes.length === 0) return fail(c, "missing_file", 400);
      // Content-Type is not trusted; only the PDF signature counts.
      if (new TextDecoder().decode(bytes.subarray(0, 5)) !== "%PDF-") return fail(c, "invalid_file_type", 400);

      const result = await registry.extract(bytes, "application");
      if (result.ok) {
        const { data, net_worth, warnings } = result;
        return c.json(SuccessResponseSchema.parse({ document_type: "application", data, net_worth, warnings }));
      }
      if (result.code === "net_worth_incomplete") {
        const error = { code: result.code, message: MESSAGES[result.code], missing_inputs: result.missing_inputs };
        c.var.logger.assign({ error_code: result.code });
        return c.json({ error, data: result.data, warnings: result.warnings }, 422);
      }
      return fail(c, result.code, 422);
    },
  );
}
