import { prisma } from "@/lib/db/prisma";

export interface HighlightData {
  id: string;
  text: string;
  note: string | null;
  pageNumber: number | null;
  createdAt: Date;
}

export async function saveHighlight(
  userId: string,
  bookId: string,
  text: string,
  note?: string,
  pageNumber?: number,
): Promise<HighlightData> {
  // Find the page if pageNumber provided
  let pageId: string | undefined;
  if (pageNumber) {
    const page = await prisma.page.findFirst({
      where: { bookId, pageNumber },
      select: { id: true },
    });
    pageId = page?.id;
  }

  const highlight = await prisma.highlight.create({
    data: {
      userId,
      bookId,
      pageId: pageId ?? null,
      text,
      note: note ?? null,
    },
    select: {
      id: true,
      text: true,
      note: true,
      createdAt: true,
      page: { select: { pageNumber: true } },
    },
  });

  return {
    id: highlight.id,
    text: highlight.text,
    note: highlight.note,
    pageNumber: highlight.page?.pageNumber ?? null,
    createdAt: highlight.createdAt,
  };
}

export async function getHighlights(
  userId: string,
  bookId: string,
): Promise<HighlightData[]> {
  const highlights = await prisma.highlight.findMany({
    where: { userId, bookId },
    select: {
      id: true,
      text: true,
      note: true,
      createdAt: true,
      page: { select: { pageNumber: true } },
    },
    orderBy: { createdAt: "desc" },
  });

  return highlights.map((h) => ({
    id: h.id,
    text: h.text,
    note: h.note,
    pageNumber: h.page?.pageNumber ?? null,
    createdAt: h.createdAt,
  }));
}

export async function updateHighlightNote(
  userId: string,
  highlightId: string,
  note: string,
): Promise<HighlightData | null> {
  const highlight = await prisma.highlight.updateMany({
    where: { id: highlightId, userId },
    data: { note },
  });

  if (highlight.count === 0) return null;

  const updated = await prisma.highlight.findUnique({
    where: { id: highlightId },
    select: {
      id: true,
      text: true,
      note: true,
      createdAt: true,
      page: { select: { pageNumber: true } },
    },
  });

  if (!updated) return null;

  return {
    id: updated.id,
    text: updated.text,
    note: updated.note,
    pageNumber: updated.page?.pageNumber ?? null,
    createdAt: updated.createdAt,
  };
}

export async function deleteHighlight(
  userId: string,
  highlightId: string,
): Promise<boolean> {
  const result = await prisma.highlight.deleteMany({
    where: { id: highlightId, userId },
  });
  return result.count > 0;
}

export async function getHighlightsByPage(
  userId: string,
  bookId: string,
  pageNumber: number,
): Promise<HighlightData[]> {
  const page = await prisma.page.findFirst({
    where: { bookId, pageNumber },
    select: { id: true },
  });

  if (!page) return [];

  const highlights = await prisma.highlight.findMany({
    where: { userId, bookId, pageId: page.id },
    select: {
      id: true,
      text: true,
      note: true,
      createdAt: true,
    },
    orderBy: { createdAt: "asc" },
  });

  return highlights.map((h) => ({
    id: h.id,
    text: h.text,
    note: h.note,
    pageNumber,
    createdAt: h.createdAt,
  }));
}
