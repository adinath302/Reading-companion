import "server-only";

import { prisma } from "@/lib/db/prisma";
import { notFound } from "next/navigation";

/**
 * Get all books for a user, ordered by last updated.
 */
export async function getUserBooks(userId: string) {
  return prisma.book.findMany({
    where: { userId },
    orderBy: { updatedAt: "desc" },
    select: {
      id: true,
      title: true,
      author: true,
      coverUrl: true,
      sourceType: true,
      status: true,
      totalPages: true,
      createdAt: true,
      updatedAt: true,
      progress: {
        select: {
          currentPage: true,
          progressPercent: true,
          lastReadAt: true,
        },
      },
    },
  });
}

/**
 * Get a single book by ID, verifying ownership.
 */
export async function getBook(userId: string, bookId: string) {
  const book = await prisma.book.findFirst({
    where: { id: bookId, userId },
    include: {
      chapters: {
        orderBy: { index: "asc" },
        select: { id: true, index: true, title: true, startPage: true, endPage: true },
      },
      progress: true,
    },
  });

  if (!book) notFound();
  return book;
}

/**
 * Create a new physical-only book entry.
 */
export async function createPhysicalBook(
  userId: string,
  data: { title: string; author?: string },
) {
  return prisma.book.create({
    data: {
      userId,
      title: data.title,
      author: data.author ?? null,
      sourceType: "physical_only",
      status: "no_text",
    },
  });
}

/**
 * Delete a book and all its children (cascaded by Prisma).
 */
export async function deleteBook(userId: string, bookId: string) {
  const book = await prisma.book.findFirst({
    where: { id: bookId, userId },
  });

  if (!book) notFound();

  return prisma.book.delete({
    where: { id: bookId },
  });
}
