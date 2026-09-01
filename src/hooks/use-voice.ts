"use client";

import { useCallback, useRef } from "react";

import { useVoiceStore } from "@/stores/voice-store";
import { AUDIO_LIMITS } from "@/types/voice";

interface UseVoiceOptions {
  /** Called when a transcript is ready. The hook processes page commands. */
  onTranscript?: (text: string) => void;
}

/**
 * Hook for push-to-talk voice recording.
 *
 * Usage:
 *   const { startRecording, stopRecording, isRecording } = useVoice();
 *
 * - `startRecording()` begins capturing audio from the microphone.
 * - `stopRecording()` stops capture, sends audio to /api/voice/transcribe,
 *   and returns the transcript.
 */
export function useVoice(options?: UseVoiceOptions) {
  const store = useVoiceStore();
  const streamRef = useRef<MediaStream | null>(null);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const cleanup = useCallback(() => {
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
  }, []);

  const startRecording = useCallback(async () => {
    try {
      store.reset();
      store.setState("listening");

      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });

      streamRef.current = stream;

      const mimeType = getSupportedMimeType();
      if (!mimeType) {
        throw new Error("No supported audio format found");
      }

      const recorder = new MediaRecorder(stream, { mimeType });
      store.setMediaRecorder(recorder);

      const chunks: Blob[] = [];
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunks.push(e.data);
      };

      recorder.start();

      // Auto-stop after max duration
      timeoutRef.current = setTimeout(() => {
        if (recorder.state === "recording") {
          recorder.stop();
        }
      }, AUDIO_LIMITS.maxDurationMs);

      // Wait for the recorder to stop, then process
      return new Promise<string | null>((resolve) => {
        recorder.onstop = async () => {
          cleanup();

          const blob = new Blob(chunks, { type: mimeType });

          if (blob.size < AUDIO_LIMITS.minBytes) {
            store.setError("I didn't catch that. Please try again.");
            store.setState("idle");
            resolve(null);
            return;
          }

          store.setState("processing");

          try {
            const formData = new FormData();
            formData.append("audio", blob, "recording.webm");

            const res = await fetch("/api/voice/transcribe", {
              method: "POST",
              body: formData,
            });

            const data = await res.json();

            if (!res.ok) {
              throw new Error(data.error?.message ?? "Transcription failed");
            }

            const transcriptText = data.transcript as string;
            store.setTranscript(transcriptText);
            store.setState("idle");

            // Notify callback
            options?.onTranscript?.(transcriptText);

            resolve(transcriptText);
          } catch (err) {
            const message = err instanceof Error ? err.message : "Something went wrong";
            store.setError(message);
            store.setState("error");
            resolve(null);
          }
        };
      });
    } catch (err) {
      cleanup();
      const message = err instanceof Error ? err.message : "Could not access microphone";
      store.setError(message);
      store.setState("error");
      return null;
    }
  }, [store, cleanup, options]);

  const stopRecording = useCallback(() => {
    const recorder = useVoiceStore.getState().mediaRecorder;
    if (recorder && recorder.state === "recording") {
      recorder.stop();
    }
  }, []);

  const resetError = useCallback(() => {
    store.setState("idle");
    store.setError(null);
  }, [store]);

  return {
    startRecording,
    stopRecording,
    resetError,
    state: store.state,
    transcript: store.transcript,
    error: store.error,
    isListening: store.state === "listening",
    isProcessing: store.state === "processing",
    isSpeaking: store.state === "speaking",
    isRecording: store.state === "listening",
  };
}

function getSupportedMimeType(): string | null {
  const types = [
    "audio/webm;codecs=opus",
    "audio/webm",
    "audio/ogg;codecs=opus",
    "audio/mp4",
  ];
  for (const type of types) {
    if (typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported(type)) {
      return type;
    }
  }
  return null;
}
