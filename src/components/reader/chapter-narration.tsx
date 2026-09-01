"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { Pause, Play, SkipBack, SkipForward, Volume2 } from "lucide-react";

interface ChapterNarrationProps {
  bookId: string;
  currentPage: number;
}

interface NarrationState {
  playing: boolean;
  currentChunk: number;
  totalChunks: number;
}

export function ChapterNarration({ bookId, currentPage }: ChapterNarrationProps) {
  const [narration, setNarration] = useState<NarrationState | null>(null);
  const [loading, setLoading] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const chunksRef = useRef<string[]>([]);
  const playFnRef = useRef<(text: string, index: number, total: number) => Promise<void>>(null);

  const playChunk = useCallback(
    async (text: string, index: number, total: number) => {
      try {
        const res = await fetch("/api/voice/speak", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text, language: "en" }),
        });

        if (!res.ok) return;

        const audioBlob = await res.blob();
        const audioUrl = URL.createObjectURL(audioBlob);

        if (audioRef.current) {
          audioRef.current.pause();
        }

        const audio = new Audio(audioUrl);
        audioRef.current = audio;

        audio.onended = () => {
          URL.revokeObjectURL(audioUrl);
          const nextIndex = index + 1;
          if (nextIndex < total) {
            setNarration((prev) =>
              prev ? { ...prev, currentChunk: nextIndex } : prev,
            );
            playFnRef.current?.(chunksRef.current[nextIndex], nextIndex, total);
          } else {
            setNarration((prev) => (prev ? { ...prev, playing: false } : prev));
          }
        };

        audio.onerror = () => {
          URL.revokeObjectURL(audioUrl);
          setNarration((prev) => (prev ? { ...prev, playing: false } : prev));
        };

        await audio.play();
      } catch {
        setNarration((prev) => (prev ? { ...prev, playing: false } : prev));
      }
    },
    [],
  );

  useEffect(() => {
    playFnRef.current = playChunk;
  }, [playChunk]);

  const loadAndPlay = useCallback(
    async (page: number) => {
      setLoading(true);
      try {
        const res = await fetch(`/api/books/${bookId}/pages/${page}`);
        if (!res.ok) return;

        const data = await res.json();
        const text = data.page?.text as string | undefined;
        if (!text) return;

        const sentences = text.split(/(?<=[.!?])\s+/);
        const chunks: string[] = [];
        let current = "";
        for (const sentence of sentences) {
          if (current.length + sentence.length > 500 && current.length > 0) {
            chunks.push(current.trim());
            current = "";
          }
          current += sentence + " ";
        }
        if (current.trim()) chunks.push(current.trim());

        chunksRef.current = chunks;
        setNarration({
          playing: true,
          currentChunk: 0,
          totalChunks: chunks.length,
        });

        void playChunk(chunks[0], 0, chunks.length);
      } finally {
        setLoading(false);
      }
    },
    [bookId, playChunk],
  );

  const handlePause = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.pause();
    }
    setNarration((prev) => (prev ? { ...prev, playing: false } : prev));
  }, []);

  const handleResume = useCallback(() => {
    if (audioRef.current) {
      void audioRef.current.play();
    }
    setNarration((prev) => (prev ? { ...prev, playing: true } : prev));
  }, []);

  const handleStop = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
    setNarration(null);
    chunksRef.current = [];
  }, []);

  const handlePrevious = useCallback(() => {
    if (!narration || narration.currentChunk <= 0) return;
    const prevIndex = narration.currentChunk - 1;
    setNarration((prev) => (prev ? { ...prev, currentChunk: prevIndex } : prev));
    playFnRef.current?.(chunksRef.current[prevIndex], prevIndex, narration.totalChunks);
  }, [narration]);

  const handleNext = useCallback(() => {
    if (!narration || narration.currentChunk >= narration.totalChunks - 1) return;
    const nextIndex = narration.currentChunk + 1;
    setNarration((prev) => (prev ? { ...prev, currentChunk: nextIndex } : prev));
    playFnRef.current?.(chunksRef.current[nextIndex], nextIndex, narration.totalChunks);
  }, [narration]);

  if (!narration) {
    return (
      <Button
        variant="outline"
        size="sm"
        onClick={() => void loadAndPlay(currentPage)}
        disabled={loading}
        className="flex items-center gap-1.5"
      >
        <Volume2 className="h-3.5 w-3.5" />
        {loading ? "Loading…" : "Read Aloud"}
      </Button>
    );
  }

  return (
    <div className="flex items-center gap-2">
      <Button
        variant="outline"
        size="icon"
        className="h-8 w-8"
        onClick={handlePrevious}
        disabled={narration.currentChunk <= 0}
      >
        <SkipBack className="h-3.5 w-3.5" />
      </Button>

      <Button
        variant="outline"
        size="icon"
        className="h-8 w-8"
        onClick={narration.playing ? handlePause : handleResume}
      >
        {narration.playing ? (
          <Pause className="h-3.5 w-3.5" />
        ) : (
          <Play className="h-3.5 w-3.5" />
        )}
      </Button>

      <Button
        variant="outline"
        size="icon"
        className="h-8 w-8"
        onClick={handleNext}
        disabled={narration.currentChunk >= narration.totalChunks - 1}
      >
        <SkipForward className="h-3.5 w-3.5" />
      </Button>

      <span className="text-xs text-zinc-400 ml-1">
        {narration.currentChunk + 1} / {narration.totalChunks}
      </span>

      <Button
        variant="ghost"
        size="sm"
        onClick={handleStop}
        className="text-xs text-zinc-400 hover:text-zinc-600"
      >
        Stop
      </Button>
    </div>
  );
}
