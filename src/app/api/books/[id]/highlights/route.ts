import { NextResponse } from "next/server";

import { getSession } from "@/lib/auth";
import {
  saveHighlight,
  getHighlights,
  deleteHighlight,
  updateHighlightNote,
} from "@/lib/db/highlights";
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
    const highlights = await getHighlights(session.user.id, id);
    return NextResponse.json({ highlights });
  } catch (e) {
    const { status, body } = toApiErrorBody(e);
    return NextResponse.json(body, { status });
  }
}

export async function POST(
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
    const { text, note, pageNumber } = body as {
      text: string;
      note?: string;
      pageNumber?: number;
    };

    if (!text || text.trim().length === 0) {
      return NextResponse.json(
        { error: { code: "validation_failed", message: "Text is required" } },
        { status: 422 },
      );
    }

    const highlight = await saveHighlight(
      session.user.id,
      id,
      text.trim(),
      note,
      pageNumber,
    );
    return NextResponse.json({ highlight }, { status: 201 });
  } catch (e) {
    const { status, body } = toApiErrorBody(e);
    return NextResponse.json(body, { status });
  }
}

export async function PATCH(request: Request) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json(
        { error: { code: "unauthorized", message: "Please sign in" } },
        { status: 401 },
      );
    }

    const body = await request.json();
    const { highlightId, note } = body as { highlightId: string; note: string };

    if (!highlightId || note === undefined) {
      return NextResponse.json(
        { error: { code: "validation_failed", message: "highlightId and note required" } },
        { status: 422 },
      );
    }

    const updated = await updateHighlightNote(session.user.id, highlightId, note);
    if (!updated) {
      return NextResponse.json(
        { error: { code: "not_found", message: "Highlight not found" } },
        { status: 404 },
      );
    }

    return NextResponse.json({ highlight: updated });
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
    const highlightId = searchParams.get("highlightId");

    if (!highlightId) {
      return NextResponse.json(
        { error: { code: "validation_failed", message: "highlightId required" } },
        { status: 422 },
      );
    }

    const deleted = await deleteHighlight(session.user.id, highlightId);
    if (!deleted) {
      return NextResponse.json(
        { error: { code: "not_found", message: "Highlight not found" } },
        { status: 404 },
      );
    }

    return NextResponse.json({ success: true });
  } catch (e) {
    const { status, body } = toApiErrorBody(e);
    return NextResponse.json(body, { status });
  }
}
