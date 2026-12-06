import OpenAI from "openai";
import { zodTextFormat } from "openai/helpers/zod";
import type { ResponseInputContent } from "openai/resources/responses/responses";
import type { z } from "zod";

export type Usage = { input_tokens: number; output_tokens: number };

export type AiResult<T> = { data: T; usage: Usage };

// The two calls the extractor needs. Tests replace this with a fake.
export type AiClient = {
  parseText<S extends z.ZodObject>(model: string, system: string, text: string, schema: S): Promise<AiResult<z.infer<S>>>;
  parseImages<S extends z.ZodObject>(
    model: string,
    pngImages: Uint8Array[],
    detail: "auto" | "low" | "high",
    system: string,
    schema: S,
  ): Promise<AiResult<z.infer<S>>>;
  parseFile<S extends z.ZodObject>(
    model: string,
    bytes: Uint8Array,
    filename: string,
    mimeType: string,
    system: string,
    schema: S,
  ): Promise<AiResult<z.infer<S>>>;
};

export class OpenAiClient implements AiClient {
  private openai: OpenAI;

  constructor(apiKey: string) {
    this.openai = new OpenAI({ apiKey });
  }

  async parseText<S extends z.ZodObject>(model: string, system: string, text: string, schema: S) {
    const response = await this.openai.responses.parse({
      model,
      reasoning: { effort: "minimal" },
      input: [
        { role: "system", content: system },
        { role: "user", content: text },
      ],
      text: { format: zodTextFormat(schema, "result") },
    });
    return this.toResult<S>(response);
  }

  async parseImages<S extends z.ZodObject>(
    model: string,
    pngImages: Uint8Array[],
    detail: "auto" | "low" | "high",
    system: string,
    schema: S,
  ) {
    const content: ResponseInputContent[] = [];
    for (const image of pngImages) {
      const base64 = Buffer.from(image).toString("base64");
      content.push({ type: "input_image", image_url: `data:image/png;base64,${base64}`, detail });
    }
    content.push({ type: "input_text", text: "Extract the fields from these pages." });

    const response = await this.openai.responses.parse({
      model,
      reasoning: { effort: "minimal" },
      input: [
        { role: "system", content: system },
        { role: "user", content },
      ],
      text: { format: zodTextFormat(schema, "result") },
    });
    return this.toResult<S>(response);
  }

  async parseFile<S extends z.ZodObject>(
    model: string,
    bytes: Uint8Array,
    filename: string,
    mimeType: string,
    system: string,
    schema: S,
  ) {
    const base64 = Buffer.from(bytes).toString("base64");
    const content: ResponseInputContent[] = [
      { type: "input_file", filename, file_data: `data:${mimeType};base64,${base64}` },
      { type: "input_text", text: "Extract the fields from this file." },
    ];

    const response = await this.openai.responses.parse({
      model,
      reasoning: { effort: "minimal" },
      input: [
        { role: "system", content: system },
        { role: "user", content },
      ],
      text: { format: zodTextFormat(schema, "result") },
    });
    return this.toResult<S>(response);
  }

  private toResult<S extends z.ZodObject>(response: {
    output_parsed: unknown;
    usage?: { input_tokens: number; output_tokens: number } | null;
  }): AiResult<z.infer<S>> {
    if (!response.output_parsed) throw new Error("model returned no parsed output");
    const usage = { input_tokens: response.usage?.input_tokens || 0, output_tokens: response.usage?.output_tokens || 0 };
    return { data: response.output_parsed as z.infer<S>, usage };
  }
}
