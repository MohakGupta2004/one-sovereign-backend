// Writes the synthetic John Doe PDFs used by the tests into tests/fixtures/, for trying the API by hand.
// These are built from scratch (anchor labels + values at V2.1 box positions), not from a real form.
import { JOHN_DOE, makeApplicationPdf } from "../tests/helpers/make-pdf";

await Bun.write("tests/fixtures/john-doe-fillable.pdf", await makeApplicationPdf(JOHN_DOE, "fillable"));
await Bun.write("tests/fixtures/john-doe-flattened.pdf", await makeApplicationPdf(JOHN_DOE, "flattened"));
console.log("Wrote tests/fixtures/john-doe-fillable.pdf and tests/fixtures/john-doe-flattened.pdf");
