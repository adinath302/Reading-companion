import { NextResponse } from "next/server";

import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/db/prisma";
import { toApiErrorBody } from "@/lib/errors";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json(
        { error: { code: "unauthorized", message: "Please sign in" } },
        { status: 401 },
      );
    }

    const { id } = await params;
    const { searchParams } = new URL(request.url);
    const query = searchParams.get("q");

    if (!query || query.trim().length === 0) {
      return NextResponse.json(
        { error: { code: "validation_failed", message: "Search query is required" } },
        { status: 422 },
      );
    }

    // Verify ownership
    const book = await prisma.book.findFirst({
      where: { id, userId: session.user.id },
      select: { id: true },
    });

    if (!book) {
      return NextResponse.json(
        { error: { code: "not_found", message: "Book not found" } },
        { status: 404 },
      );
    }

    // Search in page text
    const results = await prisma.page.findMany({
      where: {
        bookId: id,
        text: { contains: query, mode: "insensitive" },
      },
      select: {
        id: true,
        pageNumber: true,
        text: true,
      },
      orderBy: { pageNumber: "asc" },
      take: 20,
    });

    // Also search in chunks
    const chunkResults = await prisma.bookChunk.findMany({
      where: {
        bookId: id,
        content: { contains: query, mode: "insensitive" },
      },
      select: {
        id: true,
        pageNumber: true,
        content: true,
      },
      orderBy: { pageNumber: "asc" },
      take: 20,
    });

    return NextResponse.json({
      pages: results,
      chunks: chunkResults,
    });
  } catch (e) {
    const { status, body } = toApiErrorBody(e);
    return NextResponse.json(body, { status });
  }
}
