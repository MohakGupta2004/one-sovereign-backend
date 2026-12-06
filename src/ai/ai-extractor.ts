import type { Config } from "../config";
import { renderPages } from "../pdf/page-renderer";
import { isReadableText, PdfInspector, type InspectedPage } from "../pdf/pdf-inspector";
import { maskSin } from "./mask-sin";
import type { AiClient, Usage } from "./openai-client";
import type { DocTypeConfig } from "./doc-types/types";

export type ExtractMeta = {
  pages_sent: number[];
  image_pages: number[];
  models: { text: string; vision: string | null };
  usage: { text: Usage; vision: Usage | null };
};

export type ExtractOutput = { data: unknown; meta: ExtractMeta };

// Runs the pipeline for one document type: inspect -> cap pages -> vision (image pages) -> text.
export class AiExtractor {
  private inspector = new PdfInspector();

  constructor(
    private client: AiClient,
    private config: Config,
    private docType: DocTypeConfig,
  ) {}

  async extract(bytes: Uint8Array): Promise<ExtractOutput> {
    const allPages = await this.inspector.inspect(bytes);
    const pages = allPages.slice(0, this.docType.maxPages);

    const imagePages: InspectedPage[] = [];
    for (const page of pages) {
      if (page.needsVision) imagePages.push(page);
    }
    const imageNumbers = imagePages.map((page) => page.number);

    let imageFindings: unknown = null;
    let visionUsage: Usage | null = null;
    if (imagePages.length > 0) {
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

    return {
      data: textResult.data,
      meta: {
        pages_sent: pages.map((page) => page.number),
        image_pages: imageNumbers,
        models: { text: this.config.TEXT_MODEL, vision: imagePages.length > 0 ? this.config.VISION_MODEL : null },
        usage: { text: textResult.usage, vision: visionUsage },
      },
    };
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
