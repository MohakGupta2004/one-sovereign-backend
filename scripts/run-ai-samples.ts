import { existsSync, mkdirSync, readdirSync, writeFileSync, readFileSync } from "node:fs";
import { AiExtractor, type FileKind } from "../src/ai/ai-extractor";
import { DOC_TYPES } from "../src/ai/doc-types";
import { OpenAiClient } from "../src/ai/openai-client";
import { loadConfig } from "../src/config";

// Usage: bun scripts/run-ai-samples.ts <doc-type> [train|test]
// Runs every PDF (and docx or xlsx, for types that accept them) in samples/<doc-type>/train and /test and writes JSON to samples/output/.
const docTypeName = process.argv[2];
const docType = DOC_TYPES[docTypeName];
if (!docType) {
  console.error(`Unknown doc type. Use one of: ${Object.keys(DOC_TYPES).join(", ")}`);
  process.exit(1);
}

const config = loadConfig(process.env);
if (!config.OPENAI_API_KEY) {
  console.error("OPENAI_API_KEY is missing. Add it to .env");
  process.exit(1);
}

const extractor = new AiExtractor(new OpenAiClient(config.OPENAI_API_KEY), config, docType);
const outputDir = "samples/output";
mkdirSync(outputDir, { recursive: true });

const onlyGroup = process.argv[3];
const groups = onlyGroup ? [onlyGroup] : ["train", "test"];

for (const group of groups) {
  const inputDir = `samples/${docTypeName}/${group}`;
  if (!existsSync(inputDir)) continue;

  for (const file of readdirSync(inputDir)) {
    const lowerName = file.toLowerCase();
    let kind: FileKind;
    if (lowerName.endsWith(".pdf")) kind = "pdf";
    else if (lowerName.endsWith(".docx")) kind = "docx";
    else if (lowerName.endsWith(".xlsx")) kind = "xlsx";
    else continue;
    if (kind !== "pdf" && !docType.acceptsOfficeFiles) continue;
    const bytes = new Uint8Array(readFileSync(`${inputDir}/${file}`));
    const output = await extractor.extract(bytes, kind);
    writeFileSync(
      `${outputDir}/${docTypeName}-${group}-${file}.${config.VISION_MODEL}.json`,
      JSON.stringify(output, null, 2),
    );
    console.log(group, file, JSON.stringify(output.data), `needs_review=${output.needs_review}`, JSON.stringify(output.warnings), JSON.stringify(output.meta.usage));
  }
}
