import { NextResponse } from "next/server";

import { getSession } from "@/lib/auth";
import { getOrCreateSettings, updateSettings } from "@/lib/db/settings";
import { toApiErrorBody } from "@/lib/errors";
import { SUPPORTED_LANGUAGES, EXPLANATION_LEVELS } from "@/types/domain";

export async function GET() {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json(
        { error: { code: "unauthorized", message: "Please sign in" } },
        { status: 401 },
      );
    }

    const settings = await getOrCreateSettings(session.user.id);
    return NextResponse.json({ settings });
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
    const { preferredLanguage, explanationLevel, ttsVoice, ttsSpeed, autoPlayAnswers } = body as {
      preferredLanguage?: string;
      explanationLevel?: string;
      ttsVoice?: string;
      ttsSpeed?: number;
      autoPlayAnswers?: boolean;
    };

    // Validate
    if (preferredLanguage && !(SUPPORTED_LANGUAGES as readonly string[]).includes(preferredLanguage)) {
      return NextResponse.json(
        { error: { code: "validation_failed", message: "Invalid language" } },
        { status: 422 },
      );
    }

    if (explanationLevel && !(EXPLANATION_LEVELS as readonly string[]).includes(explanationLevel)) {
      return NextResponse.json(
        { error: { code: "validation_failed", message: "Invalid explanation level" } },
        { status: 422 },
      );
    }

    if (ttsSpeed !== undefined && (ttsSpeed < 0.5 || ttsSpeed > 2.0)) {
      return NextResponse.json(
        { error: { code: "validation_failed", message: "TTS speed must be between 0.5 and 2.0" } },
        { status: 422 },
      );
    }

    const settings = await updateSettings(session.user.id, {
      preferredLanguage: preferredLanguage as "en" | "hi" | "mr" | undefined,
      explanationLevel: explanationLevel as "very_simple" | "simple" | "normal" | "detailed" | undefined,
      ttsVoice,
      ttsSpeed,
      autoPlayAnswers,
    });

    return NextResponse.json({ settings });
  } catch (e) {
    const { status, body } = toApiErrorBody(e);
    return NextResponse.json(body, { status });
  }
}
