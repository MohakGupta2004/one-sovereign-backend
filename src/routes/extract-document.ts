import { Hono, type Context } from "hono";
import { bodyLimit } from "hono/body-limit";
import type { PinoLogger } from "hono-pino";
import { AiExtractor, type FileKind } from "../ai/ai-extractor";
import { DOC_TYPES } from "../ai/doc-types";
import { OpenAiClient, type AiClient } from "../ai/openai-client";
import type { Config } from "../config";
import { ParseError } from "../pdf/pdf-loader";
import type { ResultStore } from "../store/result-store";

const MESSAGES = {
  missing_file: "The request body is empty. Send the file as the raw request body.",
  invalid_file_type: "The request body is not a supported file. Send a PDF (or a docx or xlsx for types that accept office files).",
  file_too_large: "The file is too large.",
  missing_case_id: "The case_id query parameter is required.",
  unknown_document_type: "This document type is not supported.",
  ai_not_configured: "The AI service is not configured.",
  could_not_parse: "The file could not be read.",
  ai_failed: "The AI service failed to process the document.",
};

type ErrorCode = keyof typeof MESSAGES;
type Env = { Variables: { logger: PinoLogger } };

// Content-Type is not trusted; only the file signature counts.
function detectFileKind(bytes: Uint8Array, acceptsOfficeFiles: boolean): FileKind | null {
  const start = Array.from(bytes.subarray(0, 5));
  const pdfSignature = [0x25, 0x50, 0x44, 0x46, 0x2d]; // %PDF-
  const zipSignature = [0x50, 0x4b, 0x03, 0x04]; // PK\x03\x04

  if (pdfSignature.every((byte, i) => start[i] === byte)) return "pdf";
  if (!acceptsOfficeFiles || !zipSignature.every((byte, i) => start[i] === byte)) return null;

  // docx and xlsx are both zips: the entry names (stored uncompressed) tell them apart.
  const zip = Buffer.from(bytes);
  if (zip.includes("word/document.xml")) return "docx";
  if (zip.includes("xl/workbook.xml")) return "xlsx";
  return null;
}

function fail(c: Context<Env>, code: ErrorCode, status: 400 | 404 | 413 | 422 | 502 | 503) {
  c.var.logger.assign({ error_code: code });
  return c.json({ error: { code, message: MESSAGES[code] } }, status);
}

// `client` can be passed in by tests; otherwise a real OpenAI client is made from the key.
export function extractDocumentRoute(config: Config, store: ResultStore, client?: AiClient) {
  const aiClient = client || (config.OPENAI_API_KEY ? new OpenAiClient(config.OPENAI_API_KEY) : null);

  return new Hono<Env>().post(
    "/:docType",
    bodyLimit({ maxSize: config.MAX_FILE_MB * 1024 * 1024, onError: (c) => fail(c as Context<Env>, "file_too_large", 413) }),
    async (c) => {
      const docType = DOC_TYPES[c.req.param("docType")];
      if (!docType) return fail(c, "unknown_document_type", 404);
      if (!aiClient) return fail(c, "ai_not_configured", 503);

      const caseId = c.req.query("case_id");
      if (!caseId) return fail(c, "missing_case_id", 400);

      const bytes = new Uint8Array(await c.req.arrayBuffer());
      if (bytes.length === 0) return fail(c, "missing_file", 400);
      const kind = detectFileKind(bytes, docType.acceptsOfficeFiles === true);
      if (!kind) return fail(c, "invalid_file_type", 400);

      const extractor = new AiExtractor(aiClient, config, docType);
      let output;
      try {
        output = await extractor.extract(bytes, kind);
      } catch (error) {
        if (error instanceof ParseError) return fail(c, "could_not_parse", 422);
        // Only the error name is logged, never the message, which could hold document text.
        c.var.logger.assign({ error_name: error instanceof Error ? error.name : "unknown" });
        return fail(c, "ai_failed", 502);
      }

      c.var.logger.assign({ models: output.meta.models, usage: output.meta.usage });
      store.add({
        id: crypto.randomUUID(),
        case_id: caseId,
        document_type: docType.type,
        created_at: new Date().toISOString(),
        data: output.data,
        warnings: output.warnings,
        needs_review: output.needs_review,
        meta: output.meta,
      });
      return c.json({ document_type: docType.type, case_id: caseId, data: output.data, warnings: output.warnings, needs_review: output.needs_review, meta: output.meta });
    },
  );
}
