/**
 * Core domain vocabulary, shared by client and server.
 *
 * Nothing in `src/types` may import server-only modules — these types cross
 * the network boundary and are referenced from client components.
 */

// ── Reading preferences ──────────────────────────────────────

/**
 * How much detail the spoken answer should carry (§25). The user can change
 * this in settings or mid-conversation ("make it simpler").
 */
export const EXPLANATION_LEVELS = [
  "very_simple",
  "simple",
  "normal",
  "detailed",
] as const;
export type ExplanationLevel = (typeof EXPLANATION_LEVELS)[number];

export const DEFAULT_EXPLANATION_LEVEL: ExplanationLevel = "simple";

/** One step simpler, saturating at `very_simple`. Drives "make it simpler". */
export function simplerLevel(level: ExplanationLevel): ExplanationLevel {
  const i = EXPLANATION_LEVELS.indexOf(level);
  return EXPLANATION_LEVELS[Math.max(0, i - 1)];
}

/** One step more detailed, saturating at `detailed`. */
export function moreDetailedLevel(level: ExplanationLevel): ExplanationLevel {
  const i = EXPLANATION_LEVELS.indexOf(level);
  return EXPLANATION_LEVELS[Math.min(EXPLANATION_LEVELS.length - 1, i + 1)];
}

/**
 * Explanation languages (§26). English ships in the MVP; Hindi and Marathi
 * are Phase 2 but are modelled now so nothing needs a migration later.
 */
export const SUPPORTED_LANGUAGES = ["en", "hi", "mr"] as const;
export type SupportedLanguage = (typeof SUPPORTED_LANGUAGES)[number];

export const LANGUAGE_LABELS: Record<SupportedLanguage, string> = {
  en: "English",
  hi: "हिन्दी (Hindi)",
  mr: "मराठी (Marathi)",
};

/** Endonym used when instructing the model which language to answer in. */
export const LANGUAGE_NAMES: Record<SupportedLanguage, string> = {
  en: "English",
  hi: "Hindi",
  mr: "Marathi",
};

export const DEFAULT_LANGUAGE: SupportedLanguage = "en";

// ── Books ────────────────────────────────────────────────────

/**
 * Where a book's text came from. This is what makes Mode A / Mode B explicit
 * in the data model rather than implicit in application logic (§3, §4).
 *
 * - `uploaded_pdf` / `uploaded_epub` — the user supplied a digital copy, so
 *   page-exact grounding is available.
 * - `public_domain` — legitimately fetched full text.
 * - `physical_only` — the user owns a paperback and nothing more. Answers
 *   must come from what the user reads aloud, or be flagged as general
 *   knowledge. Never from invented "book content" (§5).
 */
export const BOOK_SOURCE_TYPES = [
  "uploaded_pdf",
  "uploaded_epub",
  "public_domain",
  "physical_only",
] as const;
export type BookSourceType = (typeof BOOK_SOURCE_TYPES)[number];

/** True when the book's full text is in our database and can be cited. */
export function hasDigitalText(source: BookSourceType): boolean {
  return source !== "physical_only";
}

export const BOOK_STATUSES = [
  "pending", // row exists, file not processed yet
  "processing", // a worker is extracting/chunking/embedding
  "ready", // queryable, with embeddings
  "failed", // processing failed; `processingError` explains why
  "no_text", // physical_only — nothing to process, still fully usable
] as const;
export type BookStatus = (typeof BOOK_STATUSES)[number];

// ── Voice ────────────────────────────────────────────────────

/** Client-side voice machine states (§8). */
export const VOICE_STATES = [
  "idle",
  "listening",
  "processing",
  "speaking",
  "error",
] as const;
export type VoiceState = (typeof VOICE_STATES)[number];

/** Short status line shown under the microphone. Deliberately terse (§7). */
export const VOICE_STATE_LABELS: Record<VoiceState, string> = {
  idle: "Tap to ask",
  listening: "Listening…",
  processing: "Thinking…",
  speaking: "Speaking…",
  error: "Sorry, I couldn't understand that. Please try again.",
};

// ── Conversation ─────────────────────────────────────────────

export type MessageRole = "user" | "assistant";

export interface ConversationTurn {
  id: string;
  role: MessageRole;
  content: string;
  createdAt: string;
}
