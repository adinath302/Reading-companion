import "server-only";

import { prisma } from "@/lib/db/prisma";

export interface SavedWordData {
  id: string;
  word: string;
  meaning: string;
  context: string | null;
  bookId: string | null;
  bookTitle: string | null;
  reviewCount: number;
  nextReviewAt: Date | null;
  createdAt: Date;
}

/**
 * Save a word to the user's vocabulary.
 */
export async function saveWord(
  userId: string,
  data: {
    word: string;
    meaning: string;
    context?: string;
    bookId?: string;
    pageId?: string;
  },
): Promise<SavedWordData> {
  const wordLower = data.word.toLowerCase();
  const bookId = data.bookId ?? null;

  // Find existing word
  const existing = await prisma.savedWord.findFirst({
    where: { userId, word: wordLower, bookId },
    include: { book: { select: { title: true } } },
  });

  let saved;
  if (existing) {
    saved = await prisma.savedWord.update({
      where: { id: existing.id },
      data: {
        meaning: data.meaning,
        ...(data.context !== undefined && { context: data.context }),
      },
      include: { book: { select: { title: true } } },
    });
  } else {
    saved = await prisma.savedWord.create({
      data: {
        userId,
        word: wordLower,
        meaning: data.meaning,
        context: data.context ?? null,
        bookId,
        pageId: data.pageId ?? null,
      },
      include: { book: { select: { title: true } } },
    });
  }

  return {
    id: saved.id,
    word: saved.word,
    meaning: saved.meaning,
    context: saved.context,
    bookId: saved.bookId,
    bookTitle: saved.book?.title ?? null,
    reviewCount: saved.reviewCount,
    nextReviewAt: saved.nextReviewAt,
    createdAt: saved.createdAt,
  };
}

/**
 * Get all saved words for a user, optionally filtered by book.
 */
export async function getSavedWords(
  userId: string,
  options?: { bookId?: string; limit?: number },
): Promise<SavedWordData[]> {
  const words = await prisma.savedWord.findMany({
    where: {
      userId,
      ...(options?.bookId && { bookId: options.bookId }),
    },
    orderBy: { createdAt: "desc" },
    take: options?.limit ?? 100,
    include: {
      book: { select: { title: true } },
    },
  });

  return words.map((w) => ({
    id: w.id,
    word: w.word,
    meaning: w.meaning,
    context: w.context,
    bookId: w.bookId,
    bookTitle: w.book?.title ?? null,
    reviewCount: w.reviewCount,
    nextReviewAt: w.nextReviewAt,
    createdAt: w.createdAt,
  }));
}

/**
 * Get words due for review (spaced repetition).
 */
export async function getWordsForReview(
  userId: string,
  limit = 10,
): Promise<SavedWordData[]> {
  const now = new Date();

  const words = await prisma.savedWord.findMany({
    where: {
      userId,
      OR: [
        { nextReviewAt: null },
        { nextReviewAt: { lte: now } },
      ],
    },
    orderBy: { nextReviewAt: "asc" },
    take: limit,
    include: {
      book: { select: { title: true } },
    },
  });

  return words.map((w) => ({
    id: w.id,
    word: w.word,
    meaning: w.meaning,
    context: w.context,
    bookId: w.bookId,
    bookTitle: w.book?.title ?? null,
    reviewCount: w.reviewCount,
    nextReviewAt: w.nextReviewAt,
    createdAt: w.createdAt,
  }));
}

/**
 * Mark a word as reviewed (update spaced repetition schedule).
 */
export async function markWordReviewed(wordId: string): Promise<void> {
  const word = await prisma.savedWord.findUnique({ where: { id: wordId } });
  if (!word) return;

  // Simple spaced repetition: intervals double each review
  const intervals = [1, 2, 4, 7, 14, 30, 60]; // days
  const nextInterval = intervals[Math.min(word.reviewCount, intervals.length - 1)];

  const nextReviewAt = new Date();
  nextReviewAt.setDate(nextReviewAt.getDate() + nextInterval);

  await prisma.savedWord.update({
    where: { id: wordId },
    data: {
      reviewCount: { increment: 1 },
      lastReviewed: new Date(),
      nextReviewAt,
    },
  });
}

/**
 * Delete a saved word.
 */
export async function deleteWord(userId: string, wordId: string): Promise<void> {
  await prisma.savedWord.deleteMany({
    where: { id: wordId, userId },
  });
}
