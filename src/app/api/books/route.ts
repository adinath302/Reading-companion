import { NextResponse } from "next/server";

import { getSession } from "@/lib/auth";
import { createPhysicalBook, getUserBooks } from "@/lib/books/service";
import { toApiErrorBody } from "@/lib/errors";

export async function GET() {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json(
        { error: { code: "unauthorized", message: "Please sign in" } },
        { status: 401 },
      );
    }

    const books = await getUserBooks(session.user.id);
    return NextResponse.json({ books });
  } catch (e) {
    const { status, body } = toApiErrorBody(e);
    return NextResponse.json(body, { status });
  }
}

export async function POST(request: Request) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json(
        { error: { code: "unauthorized", message: "Please sign in" } },
        { status: 401 },
      );
    }

    const body = await request.json();
    const { title, author } = body as { title?: string; author?: string };

    if (!title || typeof title !== "string" || title.trim().length === 0) {
      return NextResponse.json(
        { error: { code: "validation_failed", message: "Title is required" } },
        { status: 422 },
      );
    }

    const book = await createPhysicalBook(session.user.id, {
      title: title.trim(),
      author: author?.trim() || undefined,
    });

    return NextResponse.json({ book }, { status: 201 });
  } catch (e) {
    const { status, body } = toApiErrorBody(e);
    return NextResponse.json(body, { status });
  }
}
