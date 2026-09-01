import "server-only";

import Anthropic from "@anthropic-ai/sdk";

import { llmEnv } from "@/lib/env";

let client: Anthropic | undefined;

function getClient(): Anthropic {
  if (client) return client;
  const cfg = llmEnv();
  client = new Anthropic({ apiKey: cfg.ANTHROPIC_API_KEY });
  return client;
}

export interface LLMResponse {
  text: string;
  inputTokens: number;
  outputTokens: number;
}

/**
 * Call the LLM with a system prompt and user message.
 */
export async function callLLM(options: {
  system: string;
  message: string;
  model?: string;
  maxTokens?: number;
}): Promise<LLMResponse> {
  const cfg = llmEnv();
  const anthropic = getClient();

  const response = await anthropic.messages.create({
    model: options.model ?? cfg.LLM_MODEL,
    max_tokens: options.maxTokens ?? 1024,
    system: options.system,
    messages: [{ role: "user", content: options.message }],
  });

  const textBlock = response.content.find((b) => b.type === "text");
  const text = textBlock?.text ?? "";

  return {
    text,
    inputTokens: response.usage.input_tokens,
    outputTokens: response.usage.output_tokens,
  };
}

/**
 * Classify the intent using the fast model.
 */
export async function classifyIntentWithLLM(question: string): Promise<string> {
  const cfg = llmEnv();

  const response = await getClient().messages.create({
    model: cfg.LLM_FAST_MODEL,
    max_tokens: 100,
    system: `Classify the user's question into one of these intents. Return ONLY the intent name, nothing else.

Intents: EXPLAIN_WORD, EXPLAIN_SENTENCE, EXPLAIN_PARAGRAPH, EXPLAIN_PAGE, EXPLAIN_CONCEPT, CLARIFY, GIVE_EXAMPLE, SIMPLIFY, TRANSLATE, ASK_BOOK, SUMMARIZE_PAGE, SUMMARIZE_CHAPTER, SUMMARIZE_BOOK, COMPARE_BOOK_CONCEPTS, GENERAL_LANGUAGE_QUESTION, UPDATE_PAGE, GENERAL_CONVERSATION`,
    messages: [{ role: "user", content: question }],
  });

  const textBlock = response.content.find((b) => b.type === "text");
  return textBlock?.text?.trim() ?? "GENERAL_LANGUAGE_QUESTION";
}
