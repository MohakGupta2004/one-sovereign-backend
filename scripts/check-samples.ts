// Runs real application PDFs in samples/application/ (gitignored) against hand-written
// <name>.expected.json files. Prints field paths only, never values.
import { readdirSync } from "node:fs";
import diff from "microdiff";
import { ApplicationExtractor } from "../src/forms/application-v21/application-extractor";

const DIR = "samples/application";
const extractor = new ApplicationExtractor();
let failures = 0;

for (const pdf of readdirSync(DIR).filter((name) => name.endsWith(".pdf"))) {
  const expectedFile = Bun.file(`${DIR}/${pdf.replace(/\.pdf$/, ".expected.json")}`);
  if (!(await expectedFile.exists())) {
    console.log(`${pdf}: no expected file`);
    failures++;
    continue;
  }

  const actual = await extractor.extract(new Uint8Array(await Bun.file(`${DIR}/${pdf}`).arrayBuffer()));
  const differences = diff(await expectedFile.json(), actual);
  console.log(`${pdf}: ${differences.length === 0 ? "match" : `${differences.length} difference(s)`}`);
  for (const difference of differences) console.log(`  ${difference.type} ${difference.path.join(".")}`);
  if (differences.length > 0) failures++;
}

process.exit(failures > 0 ? 1 : 0);
