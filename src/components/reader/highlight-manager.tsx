"use client";

import { useCallback, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Trash2, StickyNote, Highlighter } from "lucide-react";

interface Highlight {
  id: string;
  text: string;
  note: string | null;
  pageNumber: number | null;
  createdAt: string;
}

interface HighlightManagerProps {
  bookId: string;
  currentPage: number;
  highlights: Highlight[];
  onHighlightsChange: (highlights: Highlight[]) => void;
}

export function HighlightManager({
  bookId,
  currentPage,
  highlights,
  onHighlightsChange,
}: HighlightManagerProps) {
  const [selectedText, setSelectedText] = useState("");
  const [showNoteDialog, setShowNoteDialog] = useState(false);
  const [noteText, setNoteText] = useState("");
  const [savingNote, setSavingNote] = useState(false);

  const handleSaveHighlight = useCallback(async () => {
    setSavingNote(true);
    try {
      const res = await fetch(`/api/books/${bookId}/highlights`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: selectedText,
          note: noteText.trim() || undefined,
          pageNumber: currentPage,
        }),
      });

      if (res.ok) {
        const data = await res.json();
        onHighlightsChange([data.highlight, ...highlights]);
        setShowNoteDialog(false);
        setSelectedText("");
        setNoteText("");
      }
    } finally {
      setSavingNote(false);
    }
  }, [bookId, selectedText, noteText, currentPage, highlights, onHighlightsChange]);

  const handleDeleteHighlight = useCallback(
    async (highlightId: string) => {
      const res = await fetch(
        `/api/books/${bookId}/highlights?highlightId=${highlightId}`,
        { method: "DELETE" },
      );
      if (res.ok) {
        onHighlightsChange(highlights.filter((h) => h.id !== highlightId));
      }
    },
    [bookId, highlights, onHighlightsChange],
  );

  return (
    <>
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-medium text-zinc-500 flex items-center gap-1">
            <Highlighter className="h-3 w-3" />
            Highlights
          </h3>
          <span className="text-xs text-zinc-400">{highlights.length}</span>
        </div>

        {highlights.length === 0 ? (
          <p className="text-xs text-zinc-400">
            Select text in the reader to highlight it.
          </p>
        ) : (
          <ScrollArea className="max-h-60">
            <div className="space-y-2">
              {highlights.map((h) => (
                <div
                  key={h.id}
                  className="group rounded-md border border-yellow-200 bg-yellow-50 p-2 dark:border-yellow-900 dark:bg-yellow-950/30"
                >
                  <p className="text-xs text-zinc-700 line-clamp-2 dark:text-zinc-300">
                    &ldquo;{h.text}&rdquo;
                  </p>
                  {h.note && (
                    <p className="mt-1 flex items-start gap-1 text-xs text-zinc-500">
                      <StickyNote className="h-3 w-3 shrink-0 mt-0.5" />
                      {h.note}
                    </p>
                  )}
                  <div className="mt-1 flex items-center justify-between">
                    <span className="text-[10px] text-zinc-400">
                      {h.pageNumber && `p. ${h.pageNumber}`}
                    </span>
                    <button
                      onClick={() => void handleDeleteHighlight(h.id)}
                      className="opacity-0 group-hover:opacity-100 transition-opacity"
                    >
                      <Trash2 className="h-3 w-3 text-zinc-400 hover:text-red-500" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </ScrollArea>
        )}
      </div>

      {/* Note dialog */}
      <Dialog open={showNoteDialog} onOpenChange={setShowNoteDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Save Highlight</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div className="rounded-md bg-yellow-50 p-3 text-sm dark:bg-yellow-950/30">
              &ldquo;{selectedText}&rdquo;
            </div>
            <Input
              value={noteText}
              onChange={(e) => setNoteText(e.target.value)}
              placeholder="Add a note (optional)…"
            />
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setShowNoteDialog(false)}
              disabled={savingNote}
            >
              Cancel
            </Button>
            <Button onClick={() => void handleSaveHighlight()} disabled={savingNote}>
              {savingNote ? "Saving…" : "Save Highlight"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
