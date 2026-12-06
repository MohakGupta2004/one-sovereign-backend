import type { Config } from "../config";
import { renderPages } from "../pdf/page-renderer";
import { isReadableText, PdfInspector, type InspectedPage } from "../pdf/pdf-inspector";
import { maskSin } from "./mask-sin";
import type { AiClient, Usage } from "./openai-client";
import type { DocTypeConfig } from "./doc-types/types";

export type FileKind = "pdf" | "xlsx";

const XLSX_MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

export type ExtractMeta = {
  input: FileKind;
  pages_sent: number[];
  image_pages: number[];
  models: { text: string; vision: string | null };
  usage: { text: Usage; vision: Usage | null };
};

// needs_review is true when the check found problems: a person must look at this result.
export type ExtractOutput = { data: unknown; warnings: string[]; needs_review: boolean; meta: ExtractMeta };

function addUsage(first: Usage, second: Usage): Usage {
  return {
    input_tokens: first.input_tokens + second.input_tokens,
    output_tokens: first.output_tokens + second.output_tokens,
  };
}

// Runs the pipeline for one document type: inspect -> cap pages -> vision (image pages) -> text.
export class AiExtractor {
  private inspector = new PdfInspector();

  constructor(
    private client: AiClient,
    private config: Config,
    private docType: DocTypeConfig,
  ) {}

  async extract(bytes: Uint8Array, kind: FileKind = "pdf"): Promise<ExtractOutput> {
    if (kind === "xlsx") return this.extractSpreadsheet(bytes);

    const allPages = await this.inspector.inspect(bytes);
    const pages = allPages.slice(0, this.docType.maxPages);

    const imageNumbers: number[] = [];
    for (const page of pages) {
      if (page.needsVision) imageNumbers.push(page.number);
    }

    const firstOutput = await this.runPages(bytes, pages, imageNumbers);
    // Text-only pass has warnings: the layout may be lost in the text, so retry once with every page as an image.
    const canRetryWithVision = firstOutput.warnings.length > 0 && imageNumbers.length === 0;
    if (!canRetryWithVision) return firstOutput;

    const allNumbers = pages.map((page) => page.number);
    const retryOutput = await this.runPages(bytes, pages, allNumbers);
    retryOutput.meta.usage.text = addUsage(firstOutput.meta.usage.text, retryOutput.meta.usage.text);

    if (retryOutput.warnings.length <= firstOutput.warnings.length) return retryOutput;
    // The retry was not better: keep the first data but report what the retry cost.
    firstOutput.meta.usage = retryOutput.meta.usage;
    firstOutput.meta.models.vision = this.config.VISION_MODEL;
    return firstOutput;
  }

  // Vision on the given pages (if any), then the text model on page text plus those findings.
  private async runPages(bytes: Uint8Array, pages: InspectedPage[], imageNumbers: number[]): Promise<ExtractOutput> {
    let imageFindings: unknown = null;
    let visionUsage: Usage | null = null;
    if (imageNumbers.length > 0) {
      const images = await renderPages(bytes, imageNumbers);
      const system = `${this.docType.systemPrompt} These pages are original pages ${imageNumbers.join(", ")} of the document, in order.`;
      const visionResult = await this.client.parseImages(
        this.config.VISION_MODEL,
        images,
        this.config.VISION_DETAIL,
        system,
        this.docType.schema,
      );
      imageFindings = visionResult.data;
      visionUsage = visionResult.usage;
    }

    const textResult = await this.client.parseText(
      this.config.TEXT_MODEL,
      this.docType.systemPrompt,
      this.buildText(pages, imageFindings),
      this.docType.schema,
    );

    const warnings = this.runCheck(textResult.data);
    return {
      data: textResult.data,
      warnings,
      needs_review: warnings.length > 0,
      meta: {
        input: "pdf",
        pages_sent: pages.map((page) => page.number),
        image_pages: imageNumbers,
        models: { text: this.config.TEXT_MODEL, vision: imageNumbers.length > 0 ? this.config.VISION_MODEL : null },
        usage: { text: textResult.usage, vision: visionUsage },
      },
    };
  }

  // A spreadsheet goes straight to the text model as a file: no page inspect, cap or vision.
  private async extractSpreadsheet(bytes: Uint8Array): Promise<ExtractOutput> {
    const result = await this.client.parseFile(
      this.config.TEXT_MODEL,
      bytes,
      "document.xlsx",
      XLSX_MIME,
      this.docType.systemPrompt,
      this.docType.schema,
    );
    const warnings = this.runCheck(result.data);
    return {
      data: result.data,
      warnings,
      needs_review: warnings.length > 0,
      meta: {
        input: "xlsx",
        pages_sent: [],
        image_pages: [],
        models: { text: this.config.TEXT_MODEL, vision: null },
        usage: { text: result.usage, vision: null },
      },
    };
  }

  private runCheck(data: unknown): string[] {
    if (!this.docType.check) return [];
    return this.docType.check(data);
  }

  private buildText(pages: InspectedPage[], imageFindings: unknown): string {
    let text = "";
    for (const page of pages) {
      // Garbled text only wastes tokens; those pages are covered by the image findings.
      if (!isReadableText(page.text)) continue;
      text += `[page ${page.number}]\n${maskSin(page.text)}\n\n`;
    }
    if (imageFindings) {
      text += `Image findings: ${JSON.stringify(imageFindings)}`;
    }
    return text;
  }
}
