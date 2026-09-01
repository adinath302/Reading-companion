"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Trash2, BookOpen, RefreshCw } from "lucide-react";

interface SavedWord {
  id: string;
  word: string;
  meaning: string;
  context: string | null;
  bookId: string | null;
  bookTitle: string | null;
  reviewCount: number;
  nextReviewAt: string | null;
  createdAt: string;
}

export function VocabularyList() {
  const [words, setWords] = useState<SavedWord[]>([]);
  const [filter, setFilter] = useState<"all" | "review">("all");
  const mountedRef = useRef(true);
  const [hasLoaded, setHasLoaded] = useState(false);

  const loading = !hasLoaded;

  // Fetch words when filter changes
  useEffect(() => {
    let cancelled = false;

    const url = filter === "review"
      ? "/api/vocabulary?review=true"
      : "/api/vocabulary";

    fetch(url)
      .then((r) => r.json())
      .then((data) => {
        if (!cancelled && mountedRef.current) {
          setWords(data.words ?? []);
          setHasLoaded(true);
        }
      })
      .catch(() => {
        if (!cancelled && mountedRef.current) {
          setHasLoaded(true);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [filter]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const handleDelete = useCallback(
    async (id: string) => {
      if (!confirm("Remove this word?")) return;
      await fetch(`/api/vocabulary?id=${id}`, { method: "DELETE" });
      setWords((prev) => prev.filter((w) => w.id !== id));
    },
    [],
  );

  return (
    <div className="space-y-4">
      <div className="flex gap-2">
        <Button
          variant={filter === "all" ? "default" : "outline"}
          size="sm"
          onClick={() => setFilter("all")}
        >
          All Words
        </Button>
        <Button
          variant={filter === "review" ? "default" : "outline"}
          size="sm"
          onClick={() => setFilter("review")}
        >
          <RefreshCw className="mr-1 h-3 w-3" />
          Due for Review
        </Button>
      </div>

      {loading ? (
        <div className="py-8 text-center text-zinc-500">Loading…</div>
      ) : words.length === 0 ? (
        <div className="rounded-lg border border-dashed p-8 text-center">
          <p className="text-zinc-500">
            {filter === "review"
              ? "No words due for review right now."
              : "No saved words yet. Ask about a word while reading to save it."}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {words.map((word) => (
            <Card key={word.id}>
              <CardHeader className="flex flex-row items-start justify-between space-y-0 pb-2">
                <div>
                  <CardTitle className="text-lg">{word.word}</CardTitle>
                  {word.bookTitle && (
                    <div className="flex items-center gap-1 mt-1 text-xs text-zinc-400">
                      <BookOpen className="h-3 w-3" />
                      <span>{word.bookTitle}</span>
                    </div>
                  )}
                </div>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8"
                  onClick={() => void handleDelete(word.id)}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </CardHeader>
              <CardContent className="space-y-2">
                <p className="text-sm text-zinc-700 dark:text-zinc-300">
                  {word.meaning}
                </p>
                {word.context && (
                  <p className="text-xs italic text-zinc-500 border-l-2 border-zinc-200 pl-2 dark:border-zinc-700">
                    &ldquo;{word.context}&rdquo;
                  </p>
                )}
                <div className="flex items-center gap-2 text-xs text-zinc-400">
                  <Badge variant="secondary" className="text-xs">
                    Reviewed {word.reviewCount}x
                  </Badge>
                  {word.nextReviewAt && (
                    <span>
                      Next review: {new Date(word.nextReviewAt).toLocaleDateString()}
                    </span>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
