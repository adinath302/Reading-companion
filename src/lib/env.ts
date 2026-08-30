import "server-only";

import { z } from "zod";

/**
 * Server-side environment configuration.
 *
 * This module is `server-only`: importing it from a client component is a
 * build error. That is deliberate — it is the single place API keys are read,
 * so a key can never be bundled into client JavaScript (§39).
 *
 * Validation is lazy. Parsing at module load would break `next build`, which
 * imports server modules in environments where secrets are absent. Instead
 * each accessor validates the slice it needs, the first time it is needed.
 */

const nonEmpty = (label: string) =>
  z.string().min(1, `${label} is required but not set`);

// ── Schemas, one per concern ─────────────────────────────────

const appSchema = z.object({
  APP_URL: z.url().default("http://localhost:3000"),
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
});

const dbSchema = z.object({
  DATABASE_URL: nonEmpty("DATABASE_URL"),
  DIRECT_URL: z.string().optional(),
});

const authSchema = z.object({
  BETTER_AUTH_SECRET: nonEmpty("BETTER_AUTH_SECRET"),
  BETTER_AUTH_URL: z.url().default("http://localhost:3000"),
});

const llmSchema = z.object({
  LLM_PROVIDER: z.enum(["anthropic"]).default("anthropic"),
  ANTHROPIC_API_KEY: nonEmpty("ANTHROPIC_API_KEY"),
  LLM_MODEL: z.string().default("claude-sonnet-5"),
  LLM_FAST_MODEL: z.string().default("claude-haiku-4-5-20251001"),
});

const embeddingSchema = z.object({
  EMBEDDING_PROVIDER: z.enum(["openai"]).default("openai"),
  EMBEDDING_MODEL: z.string().default("text-embedding-3-small"),
  EMBEDDING_DIMENSIONS: z.coerce.number().int().positive().default(1536),
  OPENAI_API_KEY: nonEmpty("OPENAI_API_KEY"),
});

const voiceSchema = z.object({
  VOICE_PROVIDER: z.enum(["openai", "browser"]).default("openai"),
  OPENAI_API_KEY: z.string().optional(),
  STT_MODEL: z.string().default("whisper-1"),
  TTS_MODEL: z.string().default("gpt-4o-mini-tts"),
  TTS_VOICE: z.string().default("alloy"),
});

const storageSchema = z
  .object({
    STORAGE_PROVIDER: z.enum(["local", "s3"]).default("local"),
    S3_BUCKET: z.string().optional(),
    S3_REGION: z.string().default("auto"),
    S3_ACCESS_KEY_ID: z.string().optional(),
    S3_SECRET_ACCESS_KEY: z.string().optional(),
    S3_ENDPOINT: z.string().optional(),
  })
  .refine(
    (v) =>
      v.STORAGE_PROVIDER !== "s3" ||
      Boolean(v.S3_BUCKET && v.S3_ACCESS_KEY_ID && v.S3_SECRET_ACCESS_KEY),
    {
      message:
        'STORAGE_PROVIDER="s3" requires S3_BUCKET, S3_ACCESS_KEY_ID and S3_SECRET_ACCESS_KEY',
    },
  );

const jobsSchema = z.object({
  JOB_RUNNER_SECRET: nonEmpty("JOB_RUNNER_SECRET"),
});

const limitsSchema = z.object({
  // 50 MB default.
  MAX_UPLOAD_BYTES: z.coerce.number().int().positive().default(52_428_800),
});

// ── Lazy, memoised access ────────────────────────────────────

/**
 * Parses `slice` out of `process.env` once and caches the result.
 * On failure the message lists every missing/invalid variable at once and
 * points at `.env.example`, rather than failing one variable per run.
 */
function lazy<T extends z.ZodType>(name: string, schema: T) {
  let cached: z.output<T> | undefined;
  return (): z.output<T> => {
    if (cached) return cached;
    const parsed = schema.safeParse(process.env);
    if (!parsed.success) {
      const details = parsed.error.issues
        .map((i) => `  • ${i.path.join(".") || "(root)"}: ${i.message}`)
        .join("\n");
      throw new Error(
        `Invalid environment for "${name}":\n${details}\n\n` +
          `Set these in .env — see .env.example for the full list.`,
      );
    }
    cached = parsed.data;
    return cached;
  };
}

export const appEnv = lazy("app", appSchema);
export const dbEnv = lazy("database", dbSchema);
export const authEnv = lazy("auth", authSchema);
export const llmEnv = lazy("llm", llmSchema);
export const embeddingEnv = lazy("embeddings", embeddingSchema);
export const voiceEnv = lazy("voice", voiceSchema);
export const storageEnv = lazy("storage", storageSchema);
export const jobsEnv = lazy("jobs", jobsSchema);
export const limitsEnv = lazy("limits", limitsSchema);

export const isProduction = () => appEnv().NODE_ENV === "production";
export const isDevelopment = () => appEnv().NODE_ENV === "development";

/**
 * Validates every slice at once. Called by `npm run env:check` so a
 * misconfigured deploy fails at the gate instead of on first user request.
 */
export function assertEnv(): void {
  appEnv();
  dbEnv();
  authEnv();
  llmEnv();
  embeddingEnv();
  voiceEnv();
  storageEnv();
  jobsEnv();
  limitsEnv();
}
