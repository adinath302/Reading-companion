import { NextResponse } from "next/server";

import { getSession } from "@/lib/auth";
import { getSTTProvider } from "@/lib/voice/stt";
import { toApiErrorBody } from "@/lib/errors";
import { AUDIO_LIMITS, isAcceptedAudioMimeType, baseMimeType } from "@/types/voice";

export async function POST(request: Request) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json(
        { error: { code: "unauthorized", message: "Please sign in" } },
        { status: 401 },
      );
    }

    const formData = await request.formData();
    const audioFile = formData.get("audio") as File | null;
    const language = formData.get("language") as string | null;

    if (!audioFile) {
      return NextResponse.json(
        { error: { code: "validation_failed", message: "No audio file provided" } },
        { status: 422 },
      );
    }

    // Validate MIME type
    const mimeType = baseMimeType(audioFile.type);
    if (!isAcceptedAudioMimeType(mimeType)) {
      return NextResponse.json(
        {
          error: {
            code: "unsupported_media_type",
            message: `Audio type "${mimeType}" is not supported. Use WebM, OGG, MP4, or WAV.`,
          },
        },
        { status: 415 },
      );
    }

    // Validate file size
    if (audioFile.size > AUDIO_LIMITS.maxBytes) {
      return NextResponse.json(
        {
          error: {
            code: "payload_too_large",
            message: "Audio file is too large",
          },
        },
        { status: 413 },
      );
    }

    if (audioFile.size < AUDIO_LIMITS.minBytes) {
      return NextResponse.json(
        {
          error: {
            code: "no_speech_detected",
            message: "I didn't catch that. Please try again.",
          },
        },
        { status: 422 },
      );
    }

    // Convert to buffer
    const audioBuffer = Buffer.from(await audioFile.arrayBuffer());

    // Transcribe
    const stt = getSTTProvider();
    const result = await stt.transcribe({
      audio: new Uint8Array(audioBuffer),
      mimeType: audioFile.type,
      languageHint: language as "en" | "hi" | "mr" | undefined,
    });

    if (!result.transcript || result.transcript.trim().length === 0) {
      return NextResponse.json(
        {
          error: {
            code: "no_speech_detected",
            message: "I didn't catch that. Please try again.",
          },
        },
        { status: 422 },
      );
    }

    return NextResponse.json({
      transcript: result.transcript,
      language: result.language,
      confidence: result.confidence,
    });
  } catch (e) {
    const { status, body } = toApiErrorBody(e);
    return NextResponse.json(body, { status });
  }
}
