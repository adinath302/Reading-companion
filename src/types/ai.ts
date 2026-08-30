import type { ExplanationLevel, SupportedLanguage } from "./domain";

/**
 * AI orchestration contracts (§5, §12, §15, §20).
 *
 * These types encode the two rules the product depends on most:
 *   1. The best available context always wins (`ContextTier`).
 *   2. An answer always knows what it was grounded in (`Grounding`), so the
 *      assistant can say "the book says" versus "in general" honestly.
 */

// ── Intents ──────────────────────────────────────────────────

/**
 * What the user is asking for (§12). Classified automatically — the user
 * never picks one.
 */
export const INTENTS = [
  "EXPLAIN_WORD",
  "EXPLAIN_SENTENCE",
  "EXPLAIN_PARAGRAPH",
  "EXPLAIN_PAGE",
  "EXPLAIN_CONCEPT",
  "CLARIFY",
  "GIVE_EXAMPLE",
  "SIMPLIFY",
  "TRANSLATE",
  "ASK_BOOK",
  "SUMMARIZE_PAGE",
  "SUMMARIZE_CHAPTER",
  "SUMMARIZE_BOOK",
  "COMPARE_BOOK_CONCEPTS",
  "GENERAL_LANGUAGE_QUESTION",
  "UPDATE_PAGE",
  "GENERAL_CONVERSATION",
] as const;
export type Intent = (typeof INTENTS)[number];

/**
 * Intents that need whole-book semantic search rather than the current page
 * (§19). Everything else is answered from exact context, which is both
 * cheaper and more accurate.
 */
export const RAG_INTENTS: ReadonlySet<Intent> = new Set<Intent>([
  "ASK_BOOK",
  "EXPLAIN_CONCEPT",
  "SUMMARIZE_CHAPTER",
  "SUMMARIZE_BOOK",
  "COMPARE_BOOK_CONCEPTS",
]);

/** Intents that lean on the immediately surrounding text. */
export const LOCAL_CONTEXT_INTENTS: ReadonlySet<Intent> = new Set<Intent>([
  "EXPLAIN_WORD",
  "EXPLAIN_SENTENCE",
  "EXPLAIN_PARAGRAPH",
  "EXPLAIN_PAGE",
  "SUMMARIZE_PAGE",
  "TRANSLATE",
]);

/**
 * Intents that only make sense relative to the previous turn, so they must
 * reuse the prior context rather than re-resolving it (§10, §32).
 */
export const FOLLOW_UP_INTENTS: ReadonlySet<Intent> = new Set<Intent>([
  "GIVE_EXAMPLE",
  "SIMPLIFY",
  "CLARIFY",
]);

export interface IntentClassification {
  intent: Intent;
  confidence: number;
  /**
   * The specific word or phrase the user asked about, when the utterance
   * named one ("what does *imperceptible* mean"). Null for broader asks.
   */
  target: string | null;
  /** Set when the user said "explain this in Hindi" or similar. */
  requestedLanguage: SupportedLanguage | null;
  /** Set by UPDATE_PAGE — "I'm on page 87" → 87. */
  requestedPage: number | null;
  /** True when the ask is inherently contextual: "what does this mean *here*". */
  needsLocalContext: boolean;
}

// ── The context hierarchy ────────────────────────────────────

/**
 * Ranked sources of grounding, best first (§5). The Context Router walks this
 * list top-down and stops when it has enough to answer well.
 *
 * The ordering is the product: a book quote beats a user-read sentence, which
 * beats a dictionary, which beats the model's own knowledge.
 */
export const CONTEXT_TIERS = [
  "selected_text", // 1. exact text the user selected or OCR'd
  "current_page", // 2. the page the reader says they are on
  "current_chapter", // 3. surrounding chapter
  "retrieved_passages", // 4. semantically relevant passages from the book
  "spoken_text", // 5. a sentence the user read aloud
  "external_reference", // 6. dictionary / encyclopedia
  "general_knowledge", // 7. the model's own language knowledge
] as const;
export type ContextTier = (typeof CONTEXT_TIERS)[number];

/** Lower rank = higher quality. Used to sort and to pick the headline tier. */
export function tierRank(tier: ContextTier): number {
  return CONTEXT_TIERS.indexOf(tier);
}

/** Tiers that are verbatim book text and may be introduced as "the book says". */
export const BOOK_GROUNDED_TIERS: ReadonlySet<ContextTier> =
  new Set<ContextTier>([
    "selected_text",
    "current_page",
    "current_chapter",
    "retrieved_passages",
  ]);

/**
 * How an answer was grounded. Drives the honesty rule in §5 — the prompt
 * builder uses this to pick between "The book says…", "Based on the sentence
 * you read…" and "In general…", and it is stored with every interaction.
 */
export interface Grounding {
  /** Highest-quality tier that actually contributed. */
  primaryTier: ContextTier;
  /** Every tier included in the prompt, best first. */
  tiers: ContextTier[];
  /** True when verbatim book text was used, so citation is possible. */
  bookGrounded: boolean;
  citations: Citation[];
}

/** A pointer back into the book, for trust and navigation (§15). */
export interface Citation {
  bookId: string;
  chapterId: string | null;
  chapterTitle: string | null;
  pageId: string | null;
  pageNumber: number | null;
  chunkId: string | null;
  /** Cosine similarity when the citation came from vector search. */
  score?: number;
}

// ── Context Router (§6) ──────────────────────────────────────

/** What the router is told about the current moment. */
export interface ContextAvailability {
  hasBookText: boolean;
  hasCurrentPage: boolean;
  hasSelectedText: boolean;
  hasSpokenText: boolean;
  hasConversationHistory: boolean;
}

export interface ContextPlan {
  /** Tiers to gather, best first. */
  tiers: ContextTier[];
  /** Whether to run vector search. False whenever exact context suffices (§19). */
  useRetrieval: boolean;
  /**
   * Set when the router cannot answer contextually and the assistant should
   * ask the user to read the sentence aloud (§4, §31).
   * e.g. "Read me the sentence you're looking at."
   */
  askUserToReadSentence: boolean;
  /** Human-readable rationale, surfaced in dev tooling for debugging. */
  reason: string;
}

// ── Context Builder (§20) ────────────────────────────────────

export interface ContextBuilderInput {
  userId: string;
  bookId: string | null;
  conversationId: string | null;
  /** The transcribed (or typed) question. */
  question: string;
  currentPage: number | null;
  /** Text the user selected on screen, or that OCR recognised. */
  selectedText: string | null;
  /** A sentence or paragraph the user read aloud (Mode B). */
  spokenText: string | null;
  intent: IntentClassification;
  language: SupportedLanguage;
  explanationLevel: ExplanationLevel;
}

/** A page or passage of book text, with provenance attached. */
export interface ContextPassage {
  tier: ContextTier;
  content: string;
  citation: Citation;
}

/**
 * Everything the prompt builder is allowed to use. Assembled under a token
 * budget — we never send the whole book (§20, §51).
 */
export interface BuiltContext {
  plan: ContextPlan;
  book: {
    id: string;
    title: string;
    author: string | null;
    hasDigitalText: boolean;
    totalPages: number | null;
  } | null;
  currentPage: number | null;
  currentChapterTitle: string | null;
  selectedText: string | null;
  spokenText: string | null;
  /** The sentence containing `selectedText`, when it could be located. */
  currentSentence: string | null;
  /** The paragraph containing `selectedText`. */
  currentParagraph: string | null;
  /** Page text before/after, for continuity across page boundaries. */
  nearbyContext: string | null;
  /** Vector-search hits. Empty unless `plan.useRetrieval`. */
  retrievedPassages: ContextPassage[];
  /** Rolling summary of older turns (§32). */
  conversationSummary: string | null;
  /** Verbatim recent turns, oldest first. */
  recentMessages: { role: "user" | "assistant"; content: string }[];
  language: SupportedLanguage;
  explanationLevel: ExplanationLevel;
  grounding: Grounding;
  /** Estimated prompt size, for budget assertions and telemetry. */
  approxTokens: number;
}

// ── Answers ──────────────────────────────────────────────────

export interface AssistantAnswer {
  /** Text optimised for being *spoken*, not read (§23). */
  text: string;
  intent: Intent;
  grounding: Grounding;
  /**
   * Set when the assistant needs something from the user before it can
   * answer contextually — the "read me the sentence" prompt (§31).
   */
  needsFromUser: "spoken_sentence" | "current_page" | null;
  usage?: { inputTokens: number; outputTokens: number };
}
