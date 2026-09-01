import "server-only";

import { prisma } from "@/lib/db/prisma";

const MAX_RECENT_MESSAGES = 10;
const SUMMARIZE_THRESHOLD = 20; // Summarize after this many messages

/**
 * Get or create a conversation for a user and book.
 */
export async function getOrCreateConversation(
  userId: string,
  bookId: string | null,
  currentPage: number | null,
): Promise<string> {
  // Find existing active conversation
  const existing = await prisma.conversation.findFirst({
    where: {
      userId,
      bookId: bookId ?? undefined,
      lastActiveAt: {
        gte: new Date(Date.now() - 2 * 60 * 60 * 1000), // Within 2 hours
      },
    },
    orderBy: { lastActiveAt: "desc" },
    select: { id: true },
  });

  if (existing) return existing.id;

  // Create new conversation
  const conversation = await prisma.conversation.create({
    data: {
      userId,
      bookId: bookId ?? undefined,
      currentPage,
    },
  });

  return conversation.id;
}

/**
 * Add a message to a conversation.
 */
export async function addMessage(
  conversationId: string,
  role: "user" | "assistant",
  content: string,
  metadata?: { intent?: string; primaryTier?: string },
): Promise<void> {
  await prisma.conversationMessage.create({
    data: {
      conversationId,
      role,
      content,
      intent: metadata?.intent ?? null,
      primaryTier: metadata?.primaryTier ?? null,
    },
  });

  // Update conversation timestamp
  await prisma.conversation.update({
    where: { id: conversationId },
    data: { lastActiveAt: new Date() },
  });

  // Check if we should summarize
  const messageCount = await prisma.conversationMessage.count({
    where: { conversationId },
  });

  if (messageCount >= SUMMARIZE_THRESHOLD) {
    await summarizeConversation(conversationId);
  }
}

/**
 * Get recent messages from a conversation.
 */
export async function getRecentMessages(conversationId: string) {
  const messages = await prisma.conversationMessage.findMany({
    where: { conversationId },
    orderBy: { createdAt: "desc" },
    take: MAX_RECENT_MESSAGES,
    select: {
      role: true,
      content: true,
      createdAt: true,
    },
  });

  return [...messages].reverse();
}

/**
 * Get the conversation summary.
 */
export async function getConversationSummary(conversationId: string) {
  const conversation = await prisma.conversation.findUnique({
    where: { id: conversationId },
    select: { summary: true, summarizedThrough: true },
  });

  return conversation;
}

/**
 * Summarize older messages in a conversation.
 * This is a simple truncation-based summary — in production,
 * you'd use the LLM to generate a proper summary.
 */
async function summarizeConversation(conversationId: string): Promise<void> {
  const conversation = await prisma.conversation.findUnique({
    where: { id: conversationId },
    select: { summarizedThrough: true },
  });

  if (!conversation) return;

  // Get messages that haven't been summarized yet
  const messages = await prisma.conversationMessage.findMany({
    where: {
      conversationId,
      createdAt: {
        gt: new Date(0), // All messages
      },
    },
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      role: true,
      content: true,
      createdAt: true,
    },
  });

  if (messages.length <= 6) return; // Don't summarize if few messages

  // Simple summary: take the first few messages and create a brief summary
  const toSummarize = messages.slice(0, Math.floor(messages.length / 2));
  const summaryText = toSummarize
    .map((m) => `${m.role === "user" ? "Reader" : "Tutor"}: ${m.content}`)
    .join("\n");

  // Create a simple summary (in production, use LLM)
  const simpleSummary = summaryText.length > 500
    ? summaryText.slice(0, 500) + "..."
    : summaryText;

  await prisma.conversation.update({
    where: { id: conversationId },
    data: {
      summary: simpleSummary,
      summarizedThrough: toSummarize.length,
    },
  });
}
