import "server-only";

import { voiceEnv } from "@/lib/env";
import type { TranscribeInput, TranscribeResult, VoiceProvider } from "@/types/voice";

// ── OpenAI Whisper provider ───────────────────────────────────

class OpenAIWhisperProvider implements VoiceProvider {
  readonly name = "openai-whisper";
  readonly serverSide = true;

  async transcribe(input: TranscribeInput): Promise<TranscribeResult> {
    const cfg = voiceEnv();
    const apiKey = cfg.OPENAI_API_KEY;
    if (!apiKey) throw new Error("OPENAI_API_KEY is required for STT");

    // Build form data for the Whisper API
    const formData = new FormData();
    // Copy to a new ArrayBuffer to avoid SharedArrayBuffer issues
    const audioData = new ArrayBuffer(input.audio.byteLength);
    new Uint8Array(audioData).set(input.audio);
    const blob = new Blob([audioData], { type: input.mimeType });
    formData.append("file", blob, "audio.webm");
    formData.append("model", cfg.STT_MODEL);

    if (input.languageHint) {
      formData.append("language", input.languageHint);
    }

    // Add vocabulary hints as a prompt
    if (input.vocabularyHints && input.vocabularyHints.length > 0) {
      formData.append("prompt", input.vocabularyHints.join(", "));
    }

    const response = await fetch("https://api.openai.com/v1/audio/transcriptions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
      },
      body: formData,
    });

    if (!response.ok) {
      const error = await response.text();
      throw new Error(`Whisper API error: ${response.status} ${error}`);
    }

    const data = await response.json();

    return {
      transcript: data.text ?? "",
      language: data.language ?? null,
      confidence: null, // Whisper doesn't report confidence
      durationSeconds: null,
    };
  }

  async speak(): Promise<never> {
    throw new Error("Use the TTS provider for speech synthesis");
  }
}

// ── Factory ───────────────────────────────────────────────────

let cached: VoiceProvider | undefined;

export function getSTTProvider(): VoiceProvider {
  if (cached) return cached;

  const cfg = voiceEnv();
  if (cfg.VOICE_PROVIDER === "openai") {
    cached = new OpenAIWhisperProvider();
  } else {
    // Browser-based STT is handled client-side
    throw new Error("Browser STT should be handled client-side");
  }

  return cached;
}
