import type { SupportedLanguage } from "./domain";

/**
 * Voice service contracts (§21, §22, §38).
 *
 * The frontend never learns which provider is in use. Swapping Whisper for
 * Deepgram, or OpenAI TTS for ElevenLabs, means adding one file under
 * `lib/voice/providers` and changing `VOICE_PROVIDER`.
 */

export interface TranscribeInput {
  audio: Uint8Array;
  /** MIME type as recorded by the browser, e.g. "audio/webm;codecs=opus". */
  mimeType: string;
  /** BCP-47 hint. Improves accuracy; providers may ignore it. */
  languageHint?: SupportedLanguage;
  /**
   * Book title and recent vocabulary, passed to the provider as a biasing
   * prompt. Proper nouns from a book are exactly what STT gets wrong.
   */
  vocabularyHints?: string[];
}

export interface TranscribeResult {
  transcript: string;
  /** Detected language, when the provider reports one. */
  language: string | null;
  /** 0–1. Providers that do not report confidence return null. */
  confidence: number | null;
  /** Audio length in seconds, when known. Used for usage accounting. */
  durationSeconds: number | null;
}

export interface SpeakInput {
  text: string;
  language: SupportedLanguage;
  /** Provider-specific voice id. Falls back to the configured default. */
  voice?: string;
  /** 0.25–4.0, where 1 is normal. */
  speed?: number;
}

export interface SpeakResult {
  audio: Uint8Array;
  mimeType: string;
}

/** Implemented by every voice provider (§38). */
export interface VoiceProvider {
  readonly name: string;
  /**
   * False for providers that run in the browser (Web Speech API), which
   * cannot be driven from a route handler. The client checks this to decide
   * whether to POST audio or synthesise locally.
   */
  readonly serverSide: boolean;
  transcribe(input: TranscribeInput): Promise<TranscribeResult>;
  speak(input: SpeakInput): Promise<SpeakResult>;
}

/**
 * Recording constraints enforced on both sides of the wire: the client stops
 * at `maxDurationMs`, the route handler rejects anything over `maxBytes`.
 */
export const AUDIO_LIMITS = {
  maxBytes: 25 * 1024 * 1024, // Whisper's own per-request ceiling.
  maxDurationMs: 120_000,
  /** Below this, assume the user tapped the mic by accident. */
  minBytes: 1_024,
} as const;

/** Container types the STT route accepts. */
export const ACCEPTED_AUDIO_MIME_TYPES = [
  "audio/webm",
  "audio/ogg",
  "audio/mp4",
  "audio/mpeg",
  "audio/wav",
  "audio/x-wav",
] as const;

/** Strips codec parameters: "audio/webm;codecs=opus" → "audio/webm". */
export function baseMimeType(mimeType: string): string {
  return mimeType.split(";")[0].trim().toLowerCase();
}

export function isAcceptedAudioMimeType(mimeType: string): boolean {
  return (ACCEPTED_AUDIO_MIME_TYPES as readonly string[]).includes(
    baseMimeType(mimeType),
  );
}
