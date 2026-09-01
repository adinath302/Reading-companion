import "server-only";

import { voiceEnv } from "@/lib/env";
import type { SpeakInput, SpeakResult, VoiceProvider } from "@/types/voice";

// ── OpenAI TTS provider ───────────────────────────────────────

class OpenAITTSProvider implements VoiceProvider {
  readonly name = "openai-tts";
  readonly serverSide = true;

  async speak(input: SpeakInput): Promise<SpeakResult> {
    const cfg = voiceEnv();
    const apiKey = cfg.OPENAI_API_KEY;
    if (!apiKey) throw new Error("OPENAI_API_KEY is required for TTS");

    const response = await fetch("https://api.openai.com/v1/audio/speech", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: cfg.TTS_MODEL,
        input: input.text,
        voice: input.voice ?? cfg.TTS_VOICE,
        speed: input.speed ?? 1.0,
        response_format: "mp3",
      }),
    });

    if (!response.ok) {
      const error = await response.text();
      throw new Error(`TTS API error: ${response.status} ${error}`);
    }

    const audioBuffer = await response.arrayBuffer();

    return {
      audio: new Uint8Array(audioBuffer),
      mimeType: "audio/mpeg",
    };
  }

  async transcribe(): Promise<never> {
    throw new Error("Use the STT provider for transcription");
  }
}

// ── Factory ───────────────────────────────────────────────────

let cached: VoiceProvider | undefined;

export function getTTSProvider(): VoiceProvider {
  if (cached) return cached;

  const cfg = voiceEnv();
  if (cfg.VOICE_PROVIDER === "openai") {
    cached = new OpenAITTSProvider();
  } else {
    throw new Error("Browser TTS should be handled client-side");
  }

  return cached;
}
