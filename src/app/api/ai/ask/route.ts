import { NextResponse } from "next/server";

import { getSession } from "@/lib/auth";
import { handleQuestion } from "@/lib/ai/orchestrator";
import { toApiErrorBody } from "@/lib/errors";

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
    const {
      bookId,
      question,
      currentPage,
      selectedText,
      spokenText,
      conversationId,
      language,
      explanationLevel,
    } = body as {
      bookId?: string;
      question?: string;
      currentPage?: number;
      selectedText?: string;
      spokenText?: string;
      conversationId?: string;
      language?: "en" | "hi" | "mr";
      explanationLevel?: "very_simple" | "simple" | "normal" | "detailed";
    };

    if (!question || typeof question !== "string" || question.trim().length === 0) {
      return NextResponse.json(
        { error: { code: "validation_failed", message: "Question is required" } },
        { status: 422 },
      );
    }

    const result = await handleQuestion({
      userId: session.user.id,
      bookId: bookId ?? null,
      question: question.trim(),
      currentPage: currentPage ?? null,
      selectedText: selectedText ?? null,
      spokenText: spokenText ?? null,
      conversationId: conversationId ?? null,
      language: language ?? "en",
      explanationLevel: explanationLevel ?? "simple",
    });

    return NextResponse.json({
      answer: result.answer.text,
      intent: result.answer.intent,
      grounding: result.answer.grounding,
      conversationId: result.conversationId,
      usage: result.answer.usage,
    });
  } catch (e) {
    const { status, body } = toApiErrorBody(e);
    return NextResponse.json(body, { status });
  }
}
