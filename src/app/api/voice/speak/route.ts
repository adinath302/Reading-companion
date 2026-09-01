import { NextResponse } from "next/server";

import { getSession } from "@/lib/auth";
import { getTTSProvider } from "@/lib/voice/tts";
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
    const { text, language, voice, speed } = body as {
      text?: string;
      language?: "en" | "hi" | "mr";
      voice?: string;
      speed?: number;
    };

    if (!text || typeof text !== "string" || text.trim().length === 0) {
      return NextResponse.json(
        { error: { code: "validation_failed", message: "Text is required" } },
        { status: 422 },
      );
    }

    const tts = getTTSProvider();
    const result = await tts.speak({
      text: text.trim(),
      language: language ?? "en",
      voice,
      speed,
    });

    // Copy to avoid SharedArrayBuffer issues
    const audioData = new ArrayBuffer(result.audio.byteLength);
    new Uint8Array(audioData).set(result.audio);

    return new Response(audioData, {
      headers: {
        "Content-Type": result.mimeType,
        "Cache-Control": "no-cache",
      },
    });
  } catch (e) {
    const { status, body } = toApiErrorBody(e);
    return NextResponse.json(body, { status });
  }
}
