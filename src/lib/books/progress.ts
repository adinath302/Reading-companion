import "server-only";

import { prisma } from "@/lib/db/prisma";

/**
 * Update the user's reading position for a book.
 */
export async function updateReadingProgress(
  userId: string,
  bookId: string,
  data: { currentPage: number; chapterId?: string },
) {
  // Get the book to calculate progress
  const book = await prisma.book.findFirst({
    where: { id: bookId, userId },
    select: { totalPages: true },
  });

  if (!book) return null;

  const progressPercent =
    book.totalPages && book.totalPages > 0
      ? Math.round((data.currentPage / book.totalPages) * 100)
      : null;

  return prisma.readingProgress.upsert({
    where: { userId_bookId: { userId, bookId } },
    update: {
      currentPage: data.currentPage,
      currentChapterId: data.chapterId ?? null,
      progressPercent,
      lastReadAt: new Date(),
    },
    create: {
      userId,
      bookId,
      currentPage: data.currentPage,
      currentChapterId: data.chapterId ?? null,
      progressPercent,
    },
  });
}

/**
 * Get the current reading position for a book.
 */
export async function getReadingProgress(userId: string, bookId: string) {
  return prisma.readingProgress.findUnique({
    where: { userId_bookId: { userId, bookId } },
  });
}
