import "server-only";

import type {
  Intent,
  IntentClassification,
} from "@/types/ai";
import type { SupportedLanguage } from "@/types/domain";

/**
 * Rule-based intent classifier.
 *
 * Uses pattern matching rather than an LLM call for speed and zero cost.
 * The classifier runs before the expensive LLM call, so it must be fast.
 * Falls back to a general intent when patterns don't match.
 */

interface IntentPattern {
  intent: Intent;
  patterns: RegExp[];
  /** Extract a target word/phrase from the matched groups */
  targetGroup?: number;
}

const LANGUAGE_KEYWORDS: Record<string, SupportedLanguage> = {
  hindi: "hi",
  marathi: "mr",
  "हिन्दी": "hi",
  "मराठी": "mr",
  "in hindi": "hi",
  "in marathi": "mr",
  "hindi में": "hi",
  "marathi मध्ये": "mr",
};

const PATTERNS: IntentPattern[] = [
  // Page update
  {
    intent: "UPDATE_PAGE",
    patterns: [
      /(?:i'?m?\s+)?(?:on\s+)?page\s+(\d+)/i,
      /(?:go\s+to|turn\s+to)\s+page\s+(\d+)/i,
    ],
  },
  // Word explanation
  {
    intent: "EXPLAIN_WORD",
    patterns: [
      /(?:what(?:'s| is| does))\s+(?:the\s+)?(?:word\s+)?["']?(\w+)["']?\s+(?:mean|definition|signif)/i,
      /(?:what does)\s+(\w+)\s+mean/i,
      /(?:define|explain)\s+(?:the\s+)?(?:word\s+)?["']?(\w+)["']?/i,
      /(?:meaning of)\s+["']?(\w+)["']?/i,
      /(?:how do you say|what is)\s+["']?(\w+)["']?/i,
    ],
    targetGroup: 1,
  },
  // Sentence explanation
  {
    intent: "EXPLAIN_SENTENCE",
    patterns: [
      /(?:explain|what does|what is)\s+(?:this\s+)?sentence/i,
      /(?:what does)\s+["'](.+?)["']\s+mean/i,
      /(?:explain)\s+["'](.+?)["'](?:\s+mean)?/i,
      /(?:what is)\s+(?:the\s+)?(?:meaning of)\s+["'](.+?)["']/i,
    ],
  },
  // Paragraph explanation
  {
    intent: "EXPLAIN_PARAGRAPH",
    patterns: [
      /(?:explain|summarize)\s+(?:this\s+)?paragraph/i,
      /(?:what does)\s+(?:this\s+)?paragraph\s+(?:mean|say)/i,
      /(?:what is)\s+(?:this\s+)?paragraph\s+(?:about|saying)/i,
    ],
  },
  // Page summary
  {
    intent: "SUMMARIZE_PAGE",
    patterns: [
      /(?:summarize|summary\s+of)\s+(?:this\s+)?(?:current\s+)?page/i,
      /(?:what(?:'s| is)\s+on)\s+(?:this\s+)?page/i,
      /(?:what does)\s+(?:this\s+)?page\s+(?:say|cover|discuss)/i,
    ],
  },
  // Chapter summary
  {
    intent: "SUMMARIZE_CHAPTER",
    patterns: [
      /(?:summarize|summary\s+of)\s+(?:this\s+)?chapter/i,
      /(?:what(?:'s| is)\s+this)\s+chapter\s+(?:about)/i,
      /(?:main\s+)?(?:ideas?\s+of|points?\s+of)\s+(?:this\s+)?chapter/i,
    ],
  },
  // Book summary
  {
    intent: "SUMMARIZE_BOOK",
    patterns: [
      /(?:summarize|summary\s+of)\s+(?:this\s+)?book/i,
      /(?:what(?:'s| is)\s+(?:this\s+)?book\s+about)/i,
      /(?:main\s+)?(?:ideas?|arguments?|themes?)\s+(?:of|in)\s+(?:this\s+)?book/i,
      /(?:what should i remember)\s+(?:from|about)\s+(?:this\s+)?book/i,
    ],
  },
  // Ask book question
  {
    intent: "ASK_BOOK",
    patterns: [
      /(?:why does|does)\s+(?:the\s+)?(?:author|writer|speaker)\s+(?:say|think|believe|argue)/i,
      /(?:what(?:'s| is)\s+(?:the\s+)?(?:author'?s?|writer'?s?)\s+(?:main|key|biggest))/i,
      /(?:how does)\s+(?:this\s+)?(?:connect|relate)\s+(?:to|with)/i,
      /(?:what examples?|what evidence)\s+(?:does|do)\s+(?:the\s+)?(?:author|writer)/i,
    ],
  },
  // Clarify
  {
    intent: "CLARIFY",
    patterns: [
      /(?:can you|please)\s+(?:clarify|elaborate|explain\s+more)/i,
      /(?:what do you mean|i don'?t understand)/i,
      /(?:say that again|repeat)/i,
    ],
  },
  // Give example
  {
    intent: "GIVE_EXAMPLE",
    patterns: [
      /(?:give|show|provide)\s+(?:me\s+)?(?:an?\s+)?example/i,
      /(?:what's|what is)\s+(?:a\s+)?(?:good\s+)?example/i,
      /(?:can you give|show me)\s+an example/i,
    ],
  },
  // Simplify
  {
    intent: "SIMPLIFY",
    patterns: [
      /(?:make it|explain it|can you)\s+simpl(?:er|ify)/i,
      /(?:in\s+)?(?:simpl(?:er|e)\s+)?words?/i,
      /(?:i don'?t understand|too complicated|too hard)/i,
    ],
  },
  // Translate
  {
    intent: "TRANSLATE",
    patterns: [
      /(?:translate|translation)\s+(?:this|it|that|in)/i,
      /(?:what(?:'s| is))\s+(?:this|it|that)\s+in\s+(?:hindi|marathi|english)/i,
    ],
  },
  // Concept explanation
  {
    intent: "EXPLAIN_CONCEPT",
    patterns: [
      /(?:what (?:is|are)|explain|define)\s+(?:the\s+)?(?:concept\s+of\s+)?["']?([A-Z][a-z]+(?:\s+[a-z]+)*)["']?/i,
      /(?:what does)\s+(?:the\s+)?(?:concept\s+of\s+)?["']?([A-Z][a-z]+(?:\s+[a-z]+)*)["']?\s+mean/i,
    ],
    targetGroup: 1,
  },
  // Compare concepts
  {
    intent: "COMPARE_BOOK_CONCEPTS",
    patterns: [
      /(?:compare|contrast|how\s+(?:do|are|does))\s+.+\s+(?:with|and|to)\s+.+/i,
      /(?:what(?:'s| is)\s+the\s+difference\s+(?:between|of))\s+.+\s+and\s+.+/i,
    ],
  },
  // General conversation
  {
    intent: "GENERAL_CONVERSATION",
    patterns: [
      /^(?:hi|hello|hey|thanks|thank you|good\s+(?:morning|afternoon|evening))[\s!.]*$/i,
      /(?:how are you|who are you)/i,
    ],
  },
];

/** Language request patterns */
const LANGUAGE_PATTERNS: RegExp[] = [
  /\b(?:in|into)\s+(hindi|marathi|english)\b/i,
  /\b(hindi|marathi)\s+(?:me|madhye|mein)\b/i,
  /explain\s+(?:this\s+)?in\s+(hindi|marathi)/i,
];

/**
 * Classify a user question into an intent.
 *
 * This is a pure function — no LLM call, no DB access.
 * Runs in < 1ms on typical input.
 */
export function classifyIntent(text: string): IntentClassification {
  const trimmed = text.trim();
  const lower = trimmed.toLowerCase();

  // Check for UPDATE_PAGE first — it's the most specific
  for (const pattern of PATTERNS) {
    if (pattern.intent === "UPDATE_PAGE") {
      for (const regex of pattern.patterns) {
        const match = trimmed.match(regex);
        if (match) {
          return {
            intent: "UPDATE_PAGE",
            confidence: 1.0,
            target: null,
            requestedLanguage: null,
            requestedPage: parseInt(match[1], 10),
            needsLocalContext: false,
          };
        }
      }
    }
  }

  // Detect language requests
  let requestedLanguage: SupportedLanguage | null = null;
  for (const regex of LANGUAGE_PATTERNS) {
    const match = lower.match(regex);
    if (match) {
      const lang = match[1]?.toLowerCase();
      if (lang && lang in LANGUAGE_KEYWORDS) {
        requestedLanguage = LANGUAGE_KEYWORDS[lang];
        break;
      }
    }
  }

  // Match against intent patterns
  for (const { intent, patterns, targetGroup } of PATTERNS) {
    if (intent === "UPDATE_PAGE") continue; // Already checked

    for (const regex of patterns) {
      const match = trimmed.match(regex);
      if (match) {
        const target = targetGroup ? match[targetGroup]?.trim() ?? null : null;
        return {
          intent,
          confidence: 0.85,
          target,
          requestedLanguage,
          requestedPage: null,
          needsLocalContext: intent === "EXPLAIN_WORD" || intent === "EXPLAIN_SENTENCE",
        };
      }
    }
  }

  // Fallback: try to detect if it's a word question
  const wordMatch = lower.match(/^(?:what does|define|explain)\s+(\w+)$/);
  if (wordMatch) {
    return {
      intent: "EXPLAIN_WORD",
      confidence: 0.7,
      target: wordMatch[1],
      requestedLanguage,
      requestedPage: null,
      needsLocalContext: true,
    };
  }

  // Check if it looks like a sentence (contains spaces and ends with punctuation)
  if (trimmed.includes(" ") && /[.!?]["']?$/.test(trimmed)) {
    return {
      intent: "EXPLAIN_SENTENCE",
      confidence: 0.6,
      target: null,
      requestedLanguage,
      requestedPage: null,
      needsLocalContext: true,
    };
  }

  // Default to a general question
  return {
    intent: "GENERAL_LANGUAGE_QUESTION",
    confidence: 0.5,
    target: null,
    requestedLanguage,
    requestedPage: null,
    needsLocalContext: false,
  };
}
