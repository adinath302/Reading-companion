import "server-only";

import { classifyIntent } from "./router";
import { buildContext } from "./context-builder";
import { buildSystemPrompt, buildUserMessage, parseAnswer } from "./prompts";
import { callLLM } from "./llm";
import { getOrCreateConversation, addMessage } from "./memory";
import type { AssistantAnswer } from "@/types/ai";
import type { ExplanationLevel, SupportedLanguage } from "@/types/domain";

/**
 * The main orchestrator. Takes a raw voice transcript and produces
 * a spoken-friendly answer, grounding it in the best available context.
 *
 * Flow:
 *   1. Classify intent
 *   2. Update reading position if needed
 *   3. Build context
 *   4. Generate prompt
 *   5. Call LLM
 *   6. Store conversation
 *   7. Return answer
 */
export async function handleQuestion(input: {
  userId: string;
  bookId: string | null;
  question: string;
  currentPage: number | null;
  selectedText?: string | null;
  spokenText?: string | null;
  conversationId?: string | null;
  language?: SupportedLanguage;
  explanationLevel?: ExplanationLevel;
}): Promise<{
  answer: AssistantAnswer;
  conversationId: string;
}> {
  const {
    userId,
    bookId,
    question,
    currentPage,
    selectedText = null,
    spokenText = null,
    conversationId: existingConversationId,
    language = "en",
    explanationLevel = "simple",
  } = input;

  // 1. Classify intent
  const intent = classifyIntent(question);

  // 2. If it's a page update, handle it without AI
  if (intent.intent === "UPDATE_PAGE" && intent.requestedPage) {
    return {
      answer: {
        text: `Page updated to ${intent.requestedPage}.`,
        intent: "UPDATE_PAGE",
        grounding: {
          primaryTier: "general_knowledge",
          tiers: [],
          bookGrounded: false,
          citations: [],
        },
        needsFromUser: null,
      },
      conversationId: existingConversationId ?? "",
    };
  }

  // 3. Get or create conversation
  const conversationId = existingConversationId
    ?? await getOrCreateConversation(userId, bookId, currentPage);

  // 4. Build context
  const ctx = await buildContext({
    userId,
    bookId,
    conversationId,
    question,
    currentPage,
    selectedText,
    spokenText,
    intent,
    language,
    explanationLevel,
  });

  // 5. Generate prompts
  const systemPrompt = buildSystemPrompt(ctx);
  const userMessage = buildUserMessage(ctx, question);

  // 6. Call LLM
  const llmResponse = await callLLM({
    system: systemPrompt,
    message: userMessage,
  });

  // 7. Parse answer
  const answer = parseAnswer(
    llmResponse.text,
    intent.intent,
    ctx.grounding,
    { inputTokens: llmResponse.inputTokens, outputTokens: llmResponse.outputTokens },
  );

  // 8. Store messages
  await addMessage(conversationId, "user", question, {
    intent: intent.intent,
    primaryTier: ctx.grounding.primaryTier,
  });

  await addMessage(conversationId, "assistant", answer.text, {
    intent: intent.intent,
    primaryTier: ctx.grounding.primaryTier,
  });

  return { answer, conversationId };
}
