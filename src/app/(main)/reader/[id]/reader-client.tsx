"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

import { useVoice } from "@/hooks/use-voice";
import { useReaderStore } from "@/stores/reader-store";
import { useVoiceStore } from "@/stores/voice-store";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { VOICE_STATE_LABELS } from "@/types/domain";
import { ArrowLeft, BookOpen, Mic, MicOff, Volume2, Loader2, BookmarkPlus, FileText } from "lucide-react";
import { BookPageViewer, type PageData } from "@/components/reader/book-page-viewer";
import { HighlightManager } from "@/components/reader/highlight-manager";
import { ChapterNarration } from "@/components/reader/chapter-narration";
import { ShareQuote } from "@/components/reader/share-quote";

interface BookInfo {
  id: string;
  title: string;
  author: string | null;
  sourceType: string;
  status: string;
  totalPages: number | null;
  currentPage: number | null;
}

interface ConversationMessage {
  role: "user" | "assistant";
  content: string;
}

interface ReaderClientProps {
  book: BookInfo;
  userId: string;
  initialPage: PageData | null;
}

export function ReaderClient({ book, initialPage }: ReaderClientProps) {
  const router = useRouter();
  const setCurrentPage = useReaderStore((s) => s.setCurrentPage);
  const [pageInput, setPageInput] = useState(book.currentPage?.toString() ?? "");
  const [pageUpdating, setPageUpdating] = useState(false);
  const [messages, setMessages] = useState<ConversationMessage[]>([]);
  const [aiLoading, setAiLoading] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [selectedHighlightText, setSelectedHighlightText] = useState("");
  const [showHighlightDialog, setShowHighlightDialog] = useState(false);
  const [highlightNote, setHighlightNote] = useState("");
  const [savingHighlight, setSavingHighlight] = useState(false);
  const [highlights, setHighlights] = useState<{ id: string; text: string; note: string | null; pageNumber: number | null; createdAt: string }[]>([]);
  const conversationIdRef = useRef<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  // Fetch highlights once on mount
  useEffect(() => {
    let cancelled = false;
    void fetch(`/api/books/${book.id}/highlights`)
      .then((r) => r.json())
      .then((data) => {
        if (!cancelled) setHighlights(data.highlights ?? []);
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [book.id]);

  const updatePage = useCallback(
    async (page: number) => {
      if (page < 1) return;
      setPageUpdating(true);
      setPageInput(page.toString());
      try {
        await fetch(`/api/books/${book.id}/progress`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ currentPage: page }),
        });
        setCurrentPage(page);
      } finally {
        setPageUpdating(false);
      }
    },
    [book.id, setCurrentPage],
  );

  // Speak text using TTS
  const speakText = useCallback(async (text: string) => {
    try {
      setIsSpeaking(true);
      useVoiceStore.getState().setState("speaking");

      const res = await fetch("/api/voice/speak", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, language: "en" }),
      });

      if (!res.ok) {
        throw new Error("TTS failed");
      }

      const audioBlob = await res.blob();
      const audioUrl = URL.createObjectURL(audioBlob);

      if (audioRef.current) {
        audioRef.current.pause();
      }

      const audio = new Audio(audioUrl);
      audioRef.current = audio;

      await new Promise<void>((resolve) => {
        audio.onended = () => {
          URL.revokeObjectURL(audioUrl);
          setIsSpeaking(false);
          useVoiceStore.getState().setState("idle");
          resolve();
        };
        audio.onerror = () => {
          URL.revokeObjectURL(audioUrl);
          setIsSpeaking(false);
          useVoiceStore.getState().setState("idle");
          resolve();
        };
        audio.play().catch(() => {
          setIsSpeaking(false);
          useVoiceStore.getState().setState("idle");
          resolve();
        });
      });
    } catch {
      setIsSpeaking(false);
      useVoiceStore.getState().setState("idle");
    }
  }, []);

  // Stop speaking
  const stopSpeaking = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
    setIsSpeaking(false);
    useVoiceStore.getState().setState("idle");
  }, []);

  // Process a question through the AI
  const processQuestion = useCallback(
    async (question: string) => {
      setAiLoading(true);
      setMessages((prev) => [...prev, { role: "user", content: question }]);

      try {
        const res = await fetch("/api/ai/ask", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            bookId: book.id,
            question,
            currentPage: useReaderStore.getState().currentPage,
            conversationId: conversationIdRef.current,
            language: "en",
            explanationLevel: "simple",
          }),
        });

        const data = await res.json();

        if (!res.ok) {
          throw new Error(data.error?.message ?? "AI request failed");
        }

        conversationIdRef.current = data.conversationId;
        const answer = data.answer as string;

        setMessages((prev) => [...prev, { role: "assistant", content: answer }]);

        // Speak the answer
        await speakText(answer);
      } catch (err) {
        const message = err instanceof Error ? err.message : "Something went wrong";
        setMessages((prev) => [
          ...prev,
          { role: "assistant", content: `Sorry, ${message.toLowerCase()}` },
        ]);
      } finally {
        setAiLoading(false);
      }
    },
    [book.id, speakText],
  );

  // Handle voice transcript
  const handleTranscript = useCallback(
    (text: string) => {
      const lower = text.toLowerCase().trim();

      // Check for page update command
      const pageMatch = lower.match(/(?:i'?m?\s+)?(?:on\s+)?page\s+(\d+)/);
      if (pageMatch) {
        const newPage = parseInt(pageMatch[1], 10);
        if (newPage > 0) {
          void updatePage(newPage);
          return;
        }
      }

      // Otherwise, process as a question
      void processQuestion(text);
    },
    [updatePage, processQuestion],
  );

  const {
    startRecording,
    stopRecording,
    state,
    error,
    resetError,
  } = useVoice({ onTranscript: handleTranscript });

  const handleMicToggle = useCallback(async () => {
    // If currently speaking, stop and start listening
    if (isSpeaking) {
      stopSpeaking();
    }

    if (state === "listening") {
      stopRecording();
    } else if (state === "idle" || state === "error") {
      resetError();
      await startRecording();
    }
  }, [state, startRecording, stopRecording, resetError, isSpeaking, stopSpeaking]);

  // Handle text input (fallback for voice)
  const [textInput, setTextInput] = useState("");
  const [saveWordOpen, setSaveWordOpen] = useState(false);
  const [saveWordText, setSaveWordText] = useState("");
  const [saveWordMeaning, setSaveWordMeaning] = useState("");
  const [saveWordSaving, setSaveWordSaving] = useState(false);

  const handleSaveWord = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      if (!saveWordText.trim() || !saveWordMeaning.trim()) return;
      setSaveWordSaving(true);
      try {
        await fetch("/api/vocabulary", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            word: saveWordText.trim(),
            meaning: saveWordMeaning.trim(),
            bookId: book.id,
          }),
        });
        setSaveWordOpen(false);
        setSaveWordText("");
        setSaveWordMeaning("");
      } finally {
        setSaveWordSaving(false);
      }
    },
    [saveWordText, saveWordMeaning, book.id],
  );

  const openSaveWord = useCallback((word?: string) => {
    setSaveWordText(word ?? "");
    setSaveWordMeaning("");
    setSaveWordOpen(true);
  }, []);

  const handleTextSubmit = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      const q = textInput.trim();
      if (!q) return;
      setTextInput("");
      void processQuestion(q);
    },
    [textInput, processQuestion],
  );

  const statusColor =
    book.status === "ready"
      ? "text-green-500"
      : book.status === "processing"
        ? "text-blue-500"
        : "text-zinc-400";

  const micState = isSpeaking ? "speaking" : state;

  return (
    <div className="flex h-full flex-col">
      {/* Header */}
      <header className="flex items-center gap-4 border-b px-4 py-3">
        <Button
          variant="ghost"
          size="icon"
          onClick={() => router.push("/library")}
          className="shrink-0"
        >
          <ArrowLeft className="h-5 w-5" />
        </Button>

        <div className="flex-1 min-w-0">
          <h1 className="truncate text-lg font-semibold">{book.title}</h1>
          {book.author && (
            <p className="truncate text-sm text-zinc-500 dark:text-zinc-400">
              {book.author}
            </p>
          )}
        </div>

        <div className={`flex items-center gap-1.5 text-xs ${statusColor}`}>
          <BookOpen className="h-3 w-3" />
          <span>
            {book.sourceType === "physical_only"
              ? "Physical"
              : book.status === "ready"
                ? "Ready"
                : book.status}
          </span>
        </div>
      </header>

      <div className="flex flex-1 overflow-hidden">
        <Tabs defaultValue="voice" className="flex flex-1 flex-col overflow-hidden">
          <div className="flex items-center justify-between border-b px-4">
            <TabsList>
              <TabsTrigger value="voice" className="flex items-center gap-1.5">
                <Mic className="h-3.5 w-3.5" />
                Voice
              </TabsTrigger>
              {book.sourceType !== "physical_only" && book.status === "ready" && (
                <TabsTrigger value="read" className="flex items-center gap-1.5">
                  <FileText className="h-3.5 w-3.5" />
                  Read
                </TabsTrigger>
              )}
            </TabsList>

            {/* Current page - always visible */}
            <div className="flex items-center gap-2">
              <p className="text-xs text-zinc-400">Page</p>
              <Input
                type="number"
                min={1}
                value={pageInput}
                onChange={(e) => setPageInput(e.target.value)}
                onBlur={() => {
                  const page = parseInt(pageInput, 10);
                  if (!isNaN(page) && page > 0) {
                    void updatePage(page);
                  } else {
                    setPageInput(useReaderStore.getState().currentPage?.toString() ?? "");
                  }
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    const page = parseInt(pageInput, 10);
                    if (!isNaN(page) && page > 0) {
                      void updatePage(page);
                      (e.target as HTMLInputElement).blur();
                    }
                  }
                }}
                disabled={pageUpdating}
                className="w-20 text-center text-sm"
              />
              {book.totalPages && (
                <span className="text-xs text-zinc-400">/ {book.totalPages}</span>
              )}
            </div>
          </div>

          {/* Voice tab */}
          <TabsContent value="voice" className="flex-1 overflow-hidden m-0">
            <div className="flex flex-1 flex-col items-center justify-center gap-6 px-4 h-full">
              {/* Microphone button */}
              <div className="flex flex-col items-center gap-3">
                <button
                  onClick={handleMicToggle}
                  disabled={state === "processing" || aiLoading}
                  className={`relative flex h-24 w-24 items-center justify-center rounded-full transition-all ${
                    micState === "listening"
                      ? "bg-red-500 text-white shadow-lg shadow-red-500/30 animate-pulse"
                      : micState === "speaking"
                        ? "bg-blue-500 text-white shadow-lg shadow-blue-500/30"
                        : micState === "processing" || aiLoading
                          ? "bg-zinc-200 text-zinc-500 dark:bg-zinc-800"
                          : micState === "error"
                            ? "bg-red-100 text-red-500 dark:bg-red-900/30"
                            : "bg-zinc-900 text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200"
                  }`}
                >
                  {micState === "listening" ? (
                    <MicOff className="h-10 w-10" />
                  ) : micState === "speaking" ? (
                    <Volume2 className="h-10 w-10" />
                  ) : micState === "processing" || aiLoading ? (
                    <Loader2 className="h-10 w-10 animate-spin" />
                  ) : (
                    <Mic className="h-10 w-10" />
                  )}
                </button>

                <p className="text-sm text-zinc-500 dark:text-zinc-400">
                  {micState === "speaking" ? "Speaking…" : VOICE_STATE_LABELS[state]}
                </p>

                {error && (
                  <p className="max-w-xs text-center text-sm text-red-500">{error}</p>
                )}
              </div>

              {/* Text input fallback */}
              <form onSubmit={handleTextSubmit} className="flex w-full max-w-md gap-2">
                <Input
                  value={textInput}
                  onChange={(e) => setTextInput(e.target.value)}
                  placeholder="Or type your question…"
                  disabled={aiLoading}
                />
                <Button type="submit" disabled={!textInput.trim() || aiLoading}>
                  Ask
                </Button>
              </form>

              {/* Voice hints */}
              <div className="max-w-md text-center">
                <p className="text-xs text-zinc-400 dark:text-zinc-500">
                  Try: &ldquo;I&apos;m on page 87&rdquo; &middot;
                  &ldquo;What does profound mean?&rdquo; &middot;
                  &ldquo;Summarize this chapter&rdquo;
                </p>
              </div>
            </div>
          </TabsContent>

          {/* Read tab */}
          {book.sourceType !== "physical_only" && book.status === "ready" && (
            <TabsContent value="read" className="flex-1 overflow-hidden m-0 flex flex-col">
              <div className="flex items-center justify-end border-b px-4 py-2">
                <ChapterNarration
                  bookId={book.id}
                  currentPage={useReaderStore.getState().currentPage ?? 1}
                />
              </div>
              <div className="flex-1 overflow-hidden">
                <BookPageViewer
                  bookId={book.id}
                  initialPage={initialPage}
                  onTextSelect={(text) => {
                    setSelectedHighlightText(text);
                    setShowHighlightDialog(true);
                  }}
                />
              </div>
            </TabsContent>
          )}
        </Tabs>

        {/* Conversation sidebar */}
        {messages.length > 0 && (
          <div className="w-80 border-l overflow-y-auto bg-zinc-50 dark:bg-zinc-900 hidden lg:block">
            <div className="p-4">
              <h2 className="mb-3 text-sm font-medium text-zinc-500">Conversation</h2>
              <div className="space-y-3">
                {messages.map((msg, i) => (
                  <div
                    key={i}
                    className={`rounded-lg p-3 text-sm ${
                      msg.role === "user"
                        ? "bg-white dark:bg-zinc-800 ml-4"
                        : "bg-blue-50 dark:bg-blue-900/20 mr-4"
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <p className="text-xs font-medium text-zinc-400">
                        {msg.role === "user" ? "You" : "Tutor"}
                      </p>
                      {msg.role === "assistant" && (
                        <button
                          onClick={() => openSaveWord()}
                          className="text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200"
                          title="Save a word"
                        >
                          <BookmarkPlus className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                    <p className="text-zinc-700 dark:text-zinc-300">{msg.content}</p>
                    {msg.role === "assistant" && (
                      <div className="mt-2 border-t pt-2">
                        <ShareQuote
                          text={msg.content}
                          bookTitle={book.title}
                          pageNumber={useReaderStore.getState().currentPage ?? undefined}
                        />
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
            <div className="border-t p-4">
              <HighlightManager
                bookId={book.id}
                currentPage={useReaderStore.getState().currentPage ?? 1}
                highlights={highlights}
                onHighlightsChange={setHighlights}
              />
            </div>
          </div>
        )}
      </div>

      {/* Save Word Dialog */}
      {saveWordOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
          <div className="w-full max-w-sm rounded-lg bg-white p-6 shadow-xl dark:bg-zinc-900">
            <h3 className="text-lg font-medium mb-4">Save Word</h3>
            <form onSubmit={handleSaveWord} className="space-y-4">
              <div>
                <label className="text-sm font-medium text-zinc-700 dark:text-zinc-300">Word</label>
                <input
                  type="text"
                  value={saveWordText}
                  onChange={(e) => setSaveWordText(e.target.value)}
                  className="mt-1 w-full rounded-md border px-3 py-2 text-sm dark:bg-zinc-800"
                  placeholder="e.g. profound"
                  autoFocus
                />
              </div>
              <div>
                <label className="text-sm font-medium text-zinc-700 dark:text-zinc-300">Meaning</label>
                <input
                  type="text"
                  value={saveWordMeaning}
                  onChange={(e) => setSaveWordMeaning(e.target.value)}
                  className="mt-1 w-full rounded-md border px-3 py-2 text-sm dark:bg-zinc-800"
                  placeholder="e.g. very deep or significant"
                />
              </div>
              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={() => setSaveWordOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={saveWordSaving || !saveWordText.trim() || !saveWordMeaning.trim()}>
                  {saveWordSaving ? "Saving…" : "Save"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Highlight Dialog */}
      {showHighlightDialog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
          <div className="w-full max-w-sm rounded-lg bg-white p-6 shadow-xl dark:bg-zinc-900">
            <h3 className="text-lg font-medium mb-4">Save Highlight</h3>
            <div className="space-y-4">
              <div className="rounded-md bg-yellow-50 p-3 text-sm dark:bg-yellow-950/30">
                &ldquo;{selectedHighlightText}&rdquo;
              </div>
              <div>
                <label className="text-sm font-medium text-zinc-700 dark:text-zinc-300">Note (optional)</label>
                <input
                  type="text"
                  value={highlightNote}
                  onChange={(e) => setHighlightNote(e.target.value)}
                  className="mt-1 w-full rounded-md border px-3 py-2 text-sm dark:bg-zinc-800"
                  placeholder="Add a note…"
                  autoFocus
                />
              </div>
              <div className="flex justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setShowHighlightDialog(false);
                    setSelectedHighlightText("");
                    setHighlightNote("");
                  }}
                  disabled={savingHighlight}
                >
                  Cancel
                </Button>
                <Button
                  onClick={async () => {
                    setSavingHighlight(true);
                    try {
                      const res = await fetch(`/api/books/${book.id}/highlights`, {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({
                          text: selectedHighlightText,
                          note: highlightNote.trim() || undefined,
                          pageNumber: useReaderStore.getState().currentPage ?? 1,
                        }),
                      });
                      if (res.ok) {
                        setShowHighlightDialog(false);
                        setSelectedHighlightText("");
                        setHighlightNote("");
                      }
                    } finally {
                      setSavingHighlight(false);
                    }
                  }}
                  disabled={savingHighlight}
                >
                  {savingHighlight ? "Saving…" : "Save Highlight"}
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
