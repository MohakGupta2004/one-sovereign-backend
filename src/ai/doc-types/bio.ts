import { z } from "zod";
import { COMMON_RULES, type DocTypeConfig } from "./types";

const ProjectSchema = z.object({
  name: z.string().nullable(),
  address: z.string().nullable(),
  project_type: z.string().nullable(),
  units: z.number().nullable(),
  size: z.string().nullable(),
  value: z.number().nullable(),
  role: z.string().nullable(),
});

// No phone or email fields on purpose: contact details are never extracted or stored.
const PersonSchema = z.object({
  name: z.string().nullable(),
  role_in_project: z.string().nullable(),
  current_company: z.string().nullable(),
  current_position: z.string().nullable(),
  years_experience: z.number().nullable(),
  education: z.array(z.string()),
  businesses_owned_or_run: z.array(z.string()),
  past_projects: z.array(ProjectSchema),
  summary: z.string().nullable(),
});

const CompanySchema = z.object({
  name: z.string().nullable(),
  description: z.string().nullable(),
  years_in_business: z.number().nullable(),
  specialties: z.array(z.string()),
  past_projects: z.array(ProjectSchema),
  summary: z.string().nullable(),
});

const BioSchema = z.object({
  source_kind: z.enum(["email", "resume", "bio", "corporate_profile", "other"]).nullable(),
  people: z.array(PersonSchema),
  companies: z.array(CompanySchema),
});

type Bio = z.infer<typeof BioSchema>;

const LEAK_WORDS = ["net worth", "income", "beacon"];

// True when one sentence has both a $ figure and a word that belongs to other documents.
function hasLeakedFigure(summary: string): boolean {
  const sentences = summary.toLowerCase().split(/(?<=[.!?])\s+/);
  for (const sentence of sentences) {
    if (!/\$\s?\d/.test(sentence)) continue;
    for (const word of LEAK_WORDS) {
      if (sentence.includes(word)) return true;
    }
  }
  return false;
}

function checkBio(data: unknown): string[] {
  const bio = data as Bio;
  const warnings: string[] = [];

  if (bio.people.length === 0 && bio.companies.length === 0) warnings.push("No people and no companies found.");

  const subjects = [...bio.people, ...bio.companies];
  for (const subject of subjects) {
    const name = subject.name || "unnamed";
    const summary = subject.summary || "";
    if (summary.trim() === "") warnings.push(`No summary for ${name}.`);
    if (hasLeakedFigure(summary)) {
      warnings.push(`Summary for ${name} has a net worth, income or beacon figure.`);
    }
    for (const project of subject.past_projects) {
      if (!project.name && !project.address) warnings.push(`A past project of ${name} has no name and no address.`);
    }
  }

  return warnings;
}

export const bioConfig: DocTypeConfig = {
  type: "bio",
  maxPages: 6,
  visionOnlyWithoutText: true,
  skipVisionRetry: true,
  acceptsOfficeFiles: true,
  systemPrompt:
    "You read a bio for a British Columbia construction or real estate loan: an email, a resume, a written bio " +
    "or a company profile. " +
    "source_kind is 'email' for any printed email message, even when its subject says resume. " +
    "people: one entry for each person the document describes. Keep each person's jobs and projects separate. " +
    "In a printed email, the sender and recipients in the header are not people of the bio unless the body describes them. " +
    "companies: [] for an email, resume or bio about people. Add a company only when the document itself is that " +
    "company's profile. An employer or a business named inside a person's bio is never a companies entry: " +
    "put it in current_company or businesses_owned_or_run. " +
    "role_in_project is the person's role in the project being financed, only if the document says it; it is not their job title at an employer. " +
    "FIRST CHECK: some emails start with a table, one project per line, each a name followed by a street address " +
    "(for example 'Custom Home 123 1 ave, Surrey'), before any person heading. Every such line is a past project " +
    "of the sender. Ten such lines give ten rows. Put these rows first in the sender's past_projects. " +
    "past_projects: go through the whole document from the first line to the last and write one row for every " +
    "project line. A plain table of project names and addresses at the top of an email, before the first name " +
    "heading, belongs to the sender: copy every line of it as its own row with its address, even when names repeat. " +
    "Then also add every bullet under every 'projects include' list. A line such as '12 shop locations in BC' is " +
    "one row. Never merge rows, never summarize a list and never skip rows. " +
    "address is the project's own address or place, otherwise null, never an empty string; " +
    "an office address in a signature is not a project address. value is the printed project value or budget; " +
    "'over $10 million' is 10000000. A floor area such as '5,000sf' is a size, never a value. role is the person's role on that project only if printed, otherwise null. " +
    "years_experience and years_in_business: only a number that is printed. " +
    "summary: 2 to 4 sentences that restate only facts written in the document. Add no praise and no conclusions " +
    "of your own. Never mention income, net worth or credit score. " +
    "Never put phone numbers, fax numbers or email addresses in any field. " +
    COMMON_RULES,
  schema: BioSchema,
  check: checkBio,
};
