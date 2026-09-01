import { NextResponse } from "next/server";

import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/db/prisma";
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

    // Verify ownership
    const conversation = await prisma.conversation.findFirst({
      where: { id, userId: session.user.id },
      include: {
        messages: {
          orderBy: { createdAt: "asc" },
          select: {
            id: true,
            role: true,
            content: true,
            intent: true,
            createdAt: true,
          },
        },
      },
    });

    if (!conversation) {
      return NextResponse.json(
        { error: { code: "not_found", message: "Conversation not found" } },
        { status: 404 },
      );
    }

    return NextResponse.json({ conversation });
  } catch (e) {
    const { status, body } = toApiErrorBody(e);
    return NextResponse.json(body, { status });
  }
}
