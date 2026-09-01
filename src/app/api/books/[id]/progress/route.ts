import { NextResponse } from "next/server";

import { getSession } from "@/lib/auth";
import { updateReadingProgress, getReadingProgress } from "@/lib/books/progress";
import { toApiErrorBody } from "@/lib/errors";

export async function GET(
  _request: Request,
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
    const progress = await getReadingProgress(session.user.id, id);
    return NextResponse.json({ progress });
  } catch (e) {
    const { status, body } = toApiErrorBody(e);
    return NextResponse.json(body, { status });
  }
}

export async function PATCH(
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
    const body = await request.json();
    const { currentPage, chapterId } = body as {
      currentPage?: number;
      chapterId?: string;
    };

    if (typeof currentPage !== "number" || currentPage < 1) {
      return NextResponse.json(
        { error: { code: "validation_failed", message: "currentPage must be a positive number" } },
        { status: 422 },
      );
    }

    const progress = await updateReadingProgress(session.user.id, id, {
      currentPage,
      chapterId,
    });

    if (!progress) {
      return NextResponse.json(
        { error: { code: "not_found", message: "Book not found" } },
        { status: 404 },
      );
    }

    return NextResponse.json({ progress });
  } catch (e) {
    const { status, body } = toApiErrorBody(e);
    return NextResponse.json(body, { status });
  }
}
