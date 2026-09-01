import { NextResponse } from "next/server";

import { getSession } from "@/lib/auth";
import { getReadingStats, getReadingHistory } from "@/lib/db/reading-stats";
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

    const [stats, history] = await Promise.all([
      getReadingStats(session.user.id),
      getReadingHistory(session.user.id),
    ]);

    return NextResponse.json({ stats, history });
  } catch (e) {
    const { status, body } = toApiErrorBody(e);
    return NextResponse.json(body, { status });
  }
}
