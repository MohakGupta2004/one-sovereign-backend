import { expect, test } from "bun:test";
import { DocumentRegistry } from "../../src/extraction/document-registry";
import { ApplicationExtractor } from "../../src/forms/application-v21/application-extractor";
import { JOHN_DOE, makeApplicationPdf } from "../helpers/make-pdf";

test("application uses ApplicationExtractor", async () => {
  const bytes = await makeApplicationPdf(JOHN_DOE, "flattened");
  const fromRegistry = await new DocumentRegistry().extract(bytes, "application");
  expect(fromRegistry).toEqual(await new ApplicationExtractor().extract(bytes));
});
