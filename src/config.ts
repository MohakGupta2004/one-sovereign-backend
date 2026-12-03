import { z } from "zod";

const ConfigSchema = z.object({
  NODE_ENV: z.enum(["development", "production"]).default("production"),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  MAX_FILE_MB: z.coerce.number().positive().default(20),
  LOG_LEVEL: z.enum(["debug", "info", "warn", "error", "silent"]).default("info"),
});

export type Config = z.infer<typeof ConfigSchema>;

// Throws with every invalid key listed, so startup fails with a clear message.
export function loadConfig(env: Record<string, string | undefined>): Config {
  return ConfigSchema.parse(env);
}
