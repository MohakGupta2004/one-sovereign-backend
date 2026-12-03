import { ApplicationExtractor, type ExtractResult } from "../forms/application-v21/application-extractor";

export type DocumentType = "application";

type Extractor = { extract(bytes: Uint8Array): Promise<ExtractResult> };

// One extractor per document type, so new types plug in without changing the route.
export class DocumentRegistry {
  private extractors: Record<DocumentType, Extractor> = {
    application: new ApplicationExtractor(),
  };

  extract(bytes: Uint8Array, type: DocumentType): Promise<ExtractResult> {
    return this.extractors[type].extract(bytes);
  }
}
