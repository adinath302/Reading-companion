import "server-only";

import { prisma } from "@/lib/db/prisma";
import { hasDigitalText } from "@/types/domain";
import type {
  BuiltContext,
  Citation,
  ContextBuilderInput,
  ContextPlan,
  ContextTier,
  Grounding,
  IntentClassification,
} from "@/types/ai";
import { RAG_INTENTS, LOCAL_CONTEXT_INTENTS, tierRank } from "@/types/ai";

/**
 * Build the context for an LLM prompt.
 *
 * Gathers the best available information from the book, conversation,
 * and user input — then packs it into a token-budgeted structure.
 */
export async function buildContext(
  input: ContextBuilderInput,
): Promise<BuiltContext> {
  // 1. Create the context plan
  const plan = createPlan(input.intent, {
    hasBookText: !!input.bookId,
    hasCurrentPage: !!input.currentPage,
    hasSelectedText: !!input.selectedText,
    hasSpokenText: !!input.spokenText,
    hasConversationHistory: !!input.conversationId,
  });

  // 2. Fetch book info
  const book = input.bookId
    ? await prisma.book.findUnique({
        where: { id: input.bookId },
        select: {
          id: true,
          title: true,
          author: true,
          sourceType: true,
          totalPages: true,
        },
      })
    : null;

  // 3. Gather passages from available tiers
  const passages = await gatherPassages(input, plan);

  // 4. Get conversation history
  const conversation = input.conversationId
    ? await prisma.conversation.findUnique({
        where: { id: input.conversationId },
        select: {
          summary: true,
          messages: {
            orderBy: { createdAt: "desc" },
            take: 10,
            select: {
              role: true,
              content: true,
            },
          },
        },
      })
    : null;

  const recentMessages = conversation
    ? [...conversation.messages].reverse().map((m) => ({
        role: m.role as "user" | "assistant",
        content: m.content,
      }))
    : [];

  // 5. Build grounding
  const grounding = buildGrounding(passages.map((p) => p.tier), passages);

  // 6. Estimate tokens (rough: 1 token ≈ 4 chars)
  const approxTokens = Math.ceil(
    (passages.reduce((s, p) => s + p.content.length, 0) +
      recentMessages.reduce((s, m) => s + m.content.length, 0) +
      input.question.length) /
      4,
  );

  return {
    plan,
    book: book
      ? {
          id: book.id,
          title: book.title,
          author: book.author,
          hasDigitalText: hasDigitalText(book.sourceType as "physical_only" | "uploaded_pdf" | "uploaded_epub" | "public_domain"),
          totalPages: book.totalPages,
        }
      : null,
    currentPage: input.currentPage,
    currentChapterTitle: passages.find((p) => p.citation.chapterTitle)?.citation.chapterTitle ?? null,
    selectedText: input.selectedText,
    spokenText: input.spokenText,
    currentSentence: passages.find((p) => p.tier === "selected_text")?.content ?? null,
    currentParagraph: passages.find((p) => p.tier === "current_page")?.content ?? null,
    nearbyContext: null,
    retrievedPassages: passages.filter((p) => p.tier === "retrieved_passages"),
    conversationSummary: conversation?.summary ?? null,
    recentMessages,
    language: input.language,
    explanationLevel: input.explanationLevel,
    grounding,
    approxTokens,
  };
}

function createPlan(
  intent: IntentClassification,
  availability: {
    hasBookText: boolean;
    hasCurrentPage: boolean;
    hasSelectedText: boolean;
    hasSpokenText: boolean;
    hasConversationHistory: boolean;
  },
): ContextPlan {
  const tiers: ContextTier[] = [];

  // Follow-up intents reuse existing context
  if (["GIVE_EXAMPLE", "SIMPLIFY", "CLARIFY"].includes(intent.intent)) {
    return {
      tiers: ["current_page", "general_knowledge"],
      useRetrieval: false,
      askUserToReadSentence: false,
      reason: "Follow-up question — reusing previous context",
    };
  }

  // RAG intents need vector search
  if (RAG_INTENTS.has(intent.intent)) {
    tiers.push("retrieved_passages");
    if (availability.hasCurrentPage) tiers.push("current_page");
    return {
      tiers,
      useRetrieval: true,
      askUserToReadSentence: false,
      reason: "Book-wide question — using RAG retrieval",
    };
  }

  // Local context intents
  if (LOCAL_CONTEXT_INTENTS.has(intent.intent)) {
    if (availability.hasSelectedText) tiers.push("selected_text");
    if (availability.hasCurrentPage) tiers.push("current_page");
    if (availability.hasSpokenText) tiers.push("spoken_text");
    if (tiers.length === 0) {
      return {
        tiers: ["general_knowledge"],
        useRetrieval: false,
        askUserToReadSentence: true,
        reason: "No local context available — asking user to read sentence",
      };
    }
    return {
      tiers,
      useRetrieval: false,
      askUserToReadSentence: false,
      reason: "Using exact page context",
    };
  }

  // UPDATE_PAGE — no AI needed
  if (intent.intent === "UPDATE_PAGE") {
    return {
      tiers: [],
      useRetrieval: false,
      askUserToReadSentence: false,
      reason: "Page update — no AI response needed",
    };
  }

  // Default: use whatever is available
  if (availability.hasCurrentPage) tiers.push("current_page");
  if (availability.hasSpokenText) tiers.push("spoken_text");
  tiers.push("general_knowledge");

  return {
    tiers,
    useRetrieval: false,
    askUserToReadSentence: !availability.hasCurrentPage && !availability.hasSpokenText,
    reason: "General question — using available context + general knowledge",
  };
}

async function gatherPassages(
  input: ContextBuilderInput,
  plan: ContextPlan,
): Promise<{ tier: ContextTier; content: string; citation: Citation }[]> {
  const passages: { tier: ContextTier; content: string; citation: Citation }[] = [];

  for (const tier of plan.tiers) {
    switch (tier) {
      case "selected_text":
        if (input.selectedText) {
          passages.push({
            tier,
            content: input.selectedText,
            citation: {
              bookId: input.bookId ?? "",
              chapterId: null,
              chapterTitle: null,
              pageId: null,
              pageNumber: input.currentPage,
              chunkId: null,
            },
          });
        }
        break;

      case "current_page":
        if (input.currentPage && input.bookId) {
          const page = await prisma.page.findFirst({
            where: {
              bookId: input.bookId,
              pageNumber: input.currentPage,
            },
            select: {
              id: true,
              text: true,
              pageNumber: true,
              chapter: {
                select: { id: true, title: true },
              },
            },
          });
          if (page) {
            passages.push({
              tier,
              content: page.text,
              citation: {
                bookId: input.bookId,
                chapterId: page.chapter?.id ?? null,
                chapterTitle: page.chapter?.title ?? null,
                pageId: page.id,
                pageNumber: page.pageNumber,
                chunkId: null,
              },
            });
          }
        }
        break;

      case "spoken_text":
        if (input.spokenText) {
          passages.push({
            tier,
            content: input.spokenText,
            citation: {
              bookId: input.bookId ?? "",
              chapterId: null,
              chapterTitle: null,
              pageId: null,
              pageNumber: input.currentPage,
              chunkId: null,
            },
          });
        }
        break;

      case "retrieved_passages":
        if (input.bookId) {
          const chunks = await prisma.bookChunk.findMany({
            where: { bookId: input.bookId },
            orderBy: { pageNumber: "asc" },
            take: 5,
            select: {
              id: true,
              content: true,
              pageNumber: true,
              chapter: {
                select: { id: true, title: true },
              },
            },
          });
          for (const chunk of chunks) {
            passages.push({
              tier,
              content: chunk.content,
              citation: {
                bookId: input.bookId,
                chapterId: chunk.chapter?.id ?? null,
                chapterTitle: chunk.chapter?.title ?? null,
                pageId: null,
                pageNumber: chunk.pageNumber,
                chunkId: chunk.id,
              },
            });
          }
        }
        break;
    }
  }

  return passages;
}

function buildGrounding(
  tiers: ContextTier[],
  passages: { tier: ContextTier; citation: Citation }[],
): Grounding {
  const sorted = [...tiers].sort((a, b) => tierRank(a) - tierRank(b));
  const primaryTier = sorted[0] ?? "general_knowledge";
  const bookGrounded = sorted.some((t) =>
    ["selected_text", "current_page", "current_chapter", "retrieved_passages"].includes(t),
  );

  return {
    primaryTier,
    tiers: sorted,
    bookGrounded,
    citations: passages.map((p) => p.citation),
  };
}
