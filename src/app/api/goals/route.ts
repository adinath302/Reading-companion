import { NextResponse } from "next/server";

import { getSession } from "@/lib/auth";
import { getReadingGoals } from "@/lib/db/goals";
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

    const goals = await getReadingGoals(session.user.id);
    return NextResponse.json({ goals });
  } catch (e) {
    const { status, body } = toApiErrorBody(e);
    return NextResponse.json(body, { status });
  }
}
