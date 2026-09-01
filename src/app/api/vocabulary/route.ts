import { NextResponse } from "next/server";

import { getSession } from "@/lib/auth";
import { saveWord, getSavedWords, deleteWord } from "@/lib/db/vocabulary";
import { toApiErrorBody } from "@/lib/errors";

export async function GET(request: Request) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json(
        { error: { code: "unauthorized", message: "Please sign in" } },
        { status: 401 },
      );
    }

    const { searchParams } = new URL(request.url);
    const bookId = searchParams.get("bookId") ?? undefined;

    const words = await getSavedWords(session.user.id, {
      bookId: bookId ?? undefined,
    });

    return NextResponse.json({ words });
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
    const { word, meaning, context, bookId, pageId } = body as {
      word?: string;
      meaning?: string;
      context?: string;
      bookId?: string;
      pageId?: string;
    };

    if (!word || typeof word !== "string" || word.trim().length === 0) {
      return NextResponse.json(
        { error: { code: "validation_failed", message: "Word is required" } },
        { status: 422 },
      );
    }

    if (!meaning || typeof meaning !== "string" || meaning.trim().length === 0) {
      return NextResponse.json(
        { error: { code: "validation_failed", message: "Meaning is required" } },
        { status: 422 },
      );
    }

    const saved = await saveWord(session.user.id, {
      word: word.trim(),
      meaning: meaning.trim(),
      context: context?.trim(),
      bookId,
      pageId,
    });

    return NextResponse.json({ word: saved }, { status: 201 });
  } catch (e) {
    const { status, body } = toApiErrorBody(e);
    return NextResponse.json(body, { status });
  }
}

export async function DELETE(request: Request) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json(
        { error: { code: "unauthorized", message: "Please sign in" } },
        { status: 401 },
      );
    }

    const { searchParams } = new URL(request.url);
    const wordId = searchParams.get("id");

    if (!wordId) {
      return NextResponse.json(
        { error: { code: "validation_failed", message: "Word ID is required" } },
        { status: 422 },
      );
    }

    await deleteWord(session.user.id, wordId);
    return NextResponse.json({ ok: true });
  } catch (e) {
    const { status, body } = toApiErrorBody(e);
    return NextResponse.json(body, { status });
  }
}
