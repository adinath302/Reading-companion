import { NextResponse } from "next/server";

import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/db/prisma";
import { toApiErrorBody } from "@/lib/errors";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string; page: string }> },
) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json(
        { error: { code: "unauthorized", message: "Please sign in" } },
        { status: 401 },
      );
    }

    const { id, page } = await params;
    const pageNumber = parseInt(page, 10);

    if (isNaN(pageNumber) || pageNumber < 1) {
      return NextResponse.json(
        { error: { code: "validation_failed", message: "Invalid page number" } },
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

    const pageData = await prisma.page.findFirst({
      where: { bookId: id, pageNumber },
      select: {
        id: true,
        pageNumber: true,
        text: true,
        chapter: {
          select: { id: true, title: true },
        },
      },
    });

    if (!pageData) {
      return NextResponse.json(
        { error: { code: "not_found", message: "Page not found" } },
        { status: 404 },
      );
    }

    return NextResponse.json({ page: pageData });
  } catch (e) {
    const { status, body } = toApiErrorBody(e);
    return NextResponse.json(body, { status });
  }
}
