import { getText, type FieldValues } from "./fields";
import { parseMoney } from "./parse";

type Question = {
  name: string;
  flagWhen: "yes" | "no";
  message: string;
  owingKey?: string;
};

// In form order, top to bottom: declaration1 .. declaration8.
const QUESTIONS: Question[] = [
  { name: "suits or judgements", flagWhen: "yes", message: "Has suits or judgements against them" },
  { name: "bankruptcy", flagWhen: "yes", message: "Has gone through bankruptcy" },
  { name: "assets pledged", flagWhen: "yes", message: "Has assets pledged or unavailable for debts" },
  { name: "marriage or separation agreement", flagWhen: "yes", message: "Has assets in a marriage or separation agreement" },
  { name: "guarantor", flagWhen: "yes", message: "Is endorser or guarantor of another person's debt" },
  { name: "property taxes up to date", flagWhen: "no", message: "Property taxes not up to date", owingKey: "owing.property_taxes" },
  { name: "mortgage payments up to date", flagWhen: "no", message: "Mortgage payments not up to date", owingKey: "owing.mortgage" },
  { name: "personal taxes owed to the CRA", flagWhen: "yes", message: "Owes personal taxes to the CRA", owingKey: "owing.cra" },
];

// Turns the 8 declaration answers into red flag messages and warnings.
export class RedFlagChecker {
  private fields: FieldValues;

  constructor(fields: FieldValues) {
    this.fields = fields;
  }

  check(): { flags: string[]; warnings: string[] } {
    const flags: string[] = [];
    const warnings: string[] = [];

    for (let i = 0; i < QUESTIONS.length; i++) {
      const question = QUESTIONS[i];
      const answer = this.fields[`declaration${i + 1}`];

      if (answer === "ambiguous") {
        warnings.push(`Declaration "${question.name}" mark needs a human check`);
        continue;
      }
      if (answer !== "yes" && answer !== "no") {
        warnings.push(`Declaration "${question.name}" is unanswered`);
        continue;
      }
      if (answer === question.flagWhen) flags.push(this.messageFor(question));
    }

    return { flags, warnings };
  }

  private messageFor(question: Question): string {
    if (!question.owingKey) return question.message;
    const owing = parseMoney(getText(this.fields, question.owingKey));
    if (owing.value === null) return question.message;
    return `${question.message} (amount owing: ${owing.value})`;
  }
}
