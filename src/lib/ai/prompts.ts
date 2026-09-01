import "server-only";

import type { BuiltContext, AssistantAnswer, Intent } from "@/types/ai";
import type { ExplanationLevel, SupportedLanguage } from "@/types/domain";

/**
 * System prompts for the reading companion.
 *
 * The prompt is assembled from context — we never send the whole book.
 * The assistant must always be honest about what it knows from the book
 * versus general knowledge.
 */

const LANGUAGE_INSTRUCTION: Record<SupportedLanguage, string> = {
  en: "Answer in English.",
  hi: "Answer in Hindi (हिन्दी). Use Hindi script for the main explanation. You may include the English word/term in parentheses if helpful.",
  mr: "Answer in Marathi (मराठी). Use Devanagari script for the main explanation. You may include the English word/term in parentheses if helpful.",
};

const LEVEL_INSTRUCTION: Record<ExplanationLevel, string> = {
  very_simple: "Use very simple words, as if explaining to a beginner. Short sentences. No jargon.",
  simple: "Use simple, clear language. Be conversational and easy to understand.",
  normal: "Use natural conversational language. Be clear but don't oversimplify.",
  detailed: "Provide a thorough explanation with nuance and depth.",
};

/**
 * Build the system prompt for a given context.
 */
export function buildSystemPrompt(ctx: BuiltContext): string {
  const parts: string[] = [];

  parts.push(`You are a patient, friendly English tutor sitting beside the reader. Your job is to help them understand what they are reading.

CORE RULES:
- Be honest about what you know from the book vs. general knowledge
- Never pretend the book says something it doesn't
- Keep responses short and spoken — 10-30 seconds when read aloud
- Use short, natural sentences
- Be conversational, not academic
- If you don't know, say so honestly`);

  // Language
  parts.push(LANGUAGE_INSTRUCTION[ctx.language]);

  // Explanation level
  parts.push(LEVEL_INSTRUCTION[ctx.explanationLevel]);

  // Book context
  if (ctx.book) {
    parts.push(`\nThe reader is reading "${ctx.book.title}"${ctx.book.author ? ` by ${ctx.book.author}` : ""}.`);

    if (!ctx.book.hasDigitalText) {
      parts.push(`IMPORTANT: You do NOT have access to the book's text. The reader owns a physical copy. Only answer from general knowledge or from what the reader tells you. Never make up book content.`);
    }
  }

  // Current page
  if (ctx.currentPage && ctx.book?.hasDigitalText) {
    parts.push(`\nCurrent page: ${ctx.currentPage}`);
  }

  // Grounding guidance
  if (ctx.grounding.bookGrounded) {
    parts.push(`\nYou have access to the book text for this page/chapter. Use it to give contextual answers. Cite the page or chapter when relevant.`);
  } else {
    parts.push(`\nYou do NOT have the book text. Answer from general knowledge. If the question is about a specific passage, ask the reader to read it aloud.`);
  }

  return parts.join("\n");
}

/**
 * Build the user message for the LLM.
 */
export function buildUserMessage(ctx: BuiltContext, question: string): string {
  const parts: string[] = [];

  // Include relevant context passages
  if (ctx.currentParagraph) {
    parts.push(`[Current page text]\n${ctx.currentParagraph}`);
  }

  if (ctx.selectedText) {
    parts.push(`[Selected text]\n${ctx.selectedText}`);
  }

  if (ctx.spokenText) {
    parts.push(`[Text the reader read aloud]\n${ctx.spokenText}`);
  }

  if (ctx.retrievedPassages.length > 0) {
    const passages = ctx.retrievedPassages
      .map((p) => `[Page ${p.citation.pageNumber}${p.citation.chapterTitle ? `, ${p.citation.chapterTitle}` : ""}]\n${p.content}`)
      .join("\n\n");
    parts.push(`[Related passages from the book]\n${passages}`);
  }

  // Conversation context
  if (ctx.conversationSummary) {
    parts.push(`[Previous conversation summary]\n${ctx.conversationSummary}`);
  }

  if (ctx.recentMessages.length > 0) {
    const recent = ctx.recentMessages
      .slice(-6) // Last 3 turns
      .map((m) => `${m.role === "user" ? "Reader" : "Tutor"}: ${m.content}`)
      .join("\n");
    parts.push(`[Recent conversation]\n${recent}`);
  }

  // The question
  parts.push(`[Reader's question]\n${question}`);

  return parts.join("\n\n");
}

/**
 * Parse the LLM response into a structured answer.
 */
export function parseAnswer(
  text: string,
  intent: Intent,
  grounding: BuiltContext["grounding"],
  usage?: { inputTokens: number; outputTokens: number },
): AssistantAnswer {
  return {
    text: text.trim(),
    intent,
    grounding,
    needsFromUser: null,
    usage,
  };
}
