import type { Config } from "../config";
import { renderPages } from "../pdf/page-renderer";
import { isReadableText, PdfInspector, photoPages, type InspectedPage } from "../pdf/pdf-inspector";
import { maskSin } from "./mask-sin";
import type { AiClient, Usage } from "./openai-client";
import type { DocTypeConfig } from "./doc-types/types";

export type FileKind = "pdf" | "xlsx" | "docx";

const MAX_ALL_PAGES = 20;
const MIN_DUPLICATE_TEXT_LENGTH = 20;

const OFFICE_MIME = {
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
};

export type ExtractMeta = {
  input: FileKind;
  pages_sent: number[];
  skipped_pages: number[];
  // Pages cut by the page limit (allPages types, or types with warnWhenCut). A person must check these.
  dropped_pages: number[];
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
    if (kind !== "pdf") return this.extractOfficeFile(bytes, kind);

    const inspectedPages = await this.inspector.inspect(bytes);
    // Found over all pages, so photo pages past the page limit are listed too.
    let photoNumbers: number[] = [];
    if (this.docType.separatePhotoPages) photoNumbers = photoPages(inspectedPages);
    const contentPages = inspectedPages.filter((page) => !photoNumbers.includes(page.number));
    const { pages, skippedPages, droppedPages } = this.pickPages(contentPages);

    const imageNumbers: number[] = [];
    for (const page of pages) {
      if (this.needsVision(page)) imageNumbers.push(page.number);
    }

    const firstOutput = await this.runPages(bytes, pages, skippedPages, droppedPages, imageNumbers, photoNumbers);
    // Text-only pass has warnings: the layout may be lost in the text, so retry once with every page as an image.
    const canRetryWithVision =
      !this.docType.skipVisionRetry && firstOutput.warnings.length > 0 && imageNumbers.length === 0;
    if (!canRetryWithVision) return firstOutput;

    const allNumbers = pages.map((page) => page.number);
    const retryOutput = await this.runPages(bytes, pages, skippedPages, droppedPages, allNumbers, photoNumbers);
    retryOutput.meta.usage.text = addUsage(firstOutput.meta.usage.text, retryOutput.meta.usage.text);

    if (retryOutput.warnings.length <= firstOutput.warnings.length) return retryOutput;
    // The retry was not better: keep the first data but report what the retry cost.
    firstOutput.meta.usage = retryOutput.meta.usage;
    firstOutput.meta.models.vision = this.config.VISION_MODEL;
    return firstOutput;
  }

  // Vision on the given pages (if any), then the text model on page text plus those findings.
  private async runPages(
    bytes: Uint8Array,
    pages: InspectedPage[],
    skippedPages: number[],
    droppedPages: number[],
    imageNumbers: number[],
    photoNumbers: number[],
  ): Promise<ExtractOutput> {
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

    // Added before the check, so the check can see it.
    let data: unknown = textResult.data;
    if (this.docType.separatePhotoPages) data = { ...textResult.data, photo_pages: photoNumbers };

    const warnings = this.runCheck(data);
    if (droppedPages.length > 0) {
      warnings.push(this.cutWarning(droppedPages));
    }
    return {
      data,
      warnings,
      needs_review: warnings.length > 0,
      meta: {
        input: "pdf",
        pages_sent: pages.map((page) => page.number),
        skipped_pages: skippedPages,
        dropped_pages: droppedPages,
        image_pages: imageNumbers,
        models: { text: this.config.TEXT_MODEL, vision: imageNumbers.length > 0 ? this.config.VISION_MODEL : null },
        usage: { text: textResult.usage, vision: visionUsage },
      },
    };
  }

  private needsVision(page: InspectedPage): boolean {
    if (this.docType.visionOnlyWithoutText) return !isReadableText(page.text);
    return page.needsVision;
  }

  private cutWarning(droppedPages: number[]): string {
    if (this.docType.allPages) {
      return `Pages ${droppedPages.join(", ")} were not read because of the ${MAX_ALL_PAGES}-page limit.`;
    }
    // Without allPages the cut pages are always one unbroken run at the end.
    const first = droppedPages[0];
    const last = droppedPages[droppedPages.length - 1];
    const range = first === last ? `${first}` : `${first}–${last}`;
    return `Pages ${range} were not read because of the ${this.docType.maxPages}-page limit.`;
  }

  // Chooses which pages to send. Default: the first maxPages.
  // allPages: remove repeats first, then apply the hard cap, and report what the cap cut off.
  private pickPages(inspectedPages: InspectedPage[]): { pages: InspectedPage[]; skippedPages: number[]; droppedPages: number[] } {
    if (!this.docType.allPages) {
      const pages = inspectedPages.slice(0, this.docType.maxPages);
      const droppedPages: number[] = [];
      if (this.docType.warnWhenCut) {
        for (const page of inspectedPages.slice(this.docType.maxPages)) {
          droppedPages.push(page.number);
        }
      }
      return { pages, skippedPages: [], droppedPages };
    }

    const keptPages: InspectedPage[] = [];
    const skippedPages: number[] = [];
    for (const page of inspectedPages) {
      if (this.docType.skipDuplicatePages && this.isDuplicate(page, keptPages)) {
        skippedPages.push(page.number);
      } else {
        keptPages.push(page);
      }
    }

    const pages = keptPages.slice(0, MAX_ALL_PAGES);
    const droppedPages: number[] = [];
    for (const page of keptPages.slice(MAX_ALL_PAGES)) {
      droppedPages.push(page.number);
    }
    return { pages, skippedPages, droppedPages };
  }

  // Pages with little or no text are never duplicates: scans have no text to compare.
  private isDuplicate(page: InspectedPage, keptPages: InspectedPage[]): boolean {
    const text = page.text.trim();
    if (text.length < MIN_DUPLICATE_TEXT_LENGTH) return false;
    for (const kept of keptPages) {
      if (kept.text.trim() === text) return true;
    }
    return false;
  }

  // An office file goes straight to the text model as a file: no page inspect, cap or vision.
  private async extractOfficeFile(bytes: Uint8Array, kind: "xlsx" | "docx"): Promise<ExtractOutput> {
    const result = await this.client.parseFile(
      this.config.TEXT_MODEL,
      bytes,
      `document.${kind}`,
      OFFICE_MIME[kind],
      this.docType.systemPrompt,
      this.docType.schema,
    );
    const warnings = this.runCheck(result.data);
    return {
      data: result.data,
      warnings,
      needs_review: warnings.length > 0,
      meta: {
        input: kind,
        pages_sent: [],
        skipped_pages: [],
        dropped_pages: [],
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
