"use client";

import { useCallback, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { ChevronLeft, ChevronRight, Search } from "lucide-react";

export interface PageData {
  id: string;
  pageNumber: number;
  text: string;
  chapter: { id: string; title: string } | null;
}

interface SearchMatch {
  pageNumber: number;
  snippet: string;
}

interface BookPageViewerProps {
  bookId: string;
  initialPage: PageData | null;
  onTextSelect?: (text: string) => void;
}

export function BookPageViewer({ bookId, initialPage, onTextSelect }: BookPageViewerProps) {
  const [currentPage, setCurrentPage] = useState(initialPage?.pageNumber ?? 1);
  const [pageData, setPageData] = useState<PageData | null>(initialPage);
  const [loading, setLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<SearchMatch[]>([]);
  const [searching, setSearching] = useState(false);

  const fetchPage = useCallback(async (page: number) => {
    setLoading(true);
    try {
      const res = await fetch(`/api/books/${bookId}/pages/${page}`);
      if (res.ok) {
        const data = await res.json();
        setPageData(data.page);
        setCurrentPage(page);
      }
    } finally {
      setLoading(false);
    }
  }, [bookId]);

  const handleSearch = useCallback(async () => {
    if (!searchQuery.trim()) return;
    setSearching(true);
    try {
      const res = await fetch(`/api/books/${bookId}/search?q=${encodeURIComponent(searchQuery)}`);
      if (res.ok) {
        const data = await res.json();
        const matches: SearchMatch[] = (data.pages ?? []).map((p: { pageNumber: number; text: string }) => {
          const idx = p.text.toLowerCase().indexOf(searchQuery.toLowerCase());
          const start = Math.max(0, idx - 40);
          const end = Math.min(p.text.length, idx + searchQuery.length + 40);
          const snippet = (start > 0 ? "…" : "") + p.text.slice(start, end) + (end < p.text.length ? "…" : "");
          return { pageNumber: p.pageNumber, snippet };
        });
        setSearchResults(matches);
      }
    } finally {
      setSearching(false);
    }
  }, [bookId, searchQuery]);

  return (
    <div className="flex flex-col h-full">
      {/* Search bar */}
      <div className="flex items-center gap-2 border-b p-3">
        <div className="relative flex-1">
          <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
          <Input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && void handleSearch()}
            placeholder="Search in book…"
            className="pl-8"
          />
        </div>
        <Button variant="outline" size="sm" onClick={() => void handleSearch()} disabled={searching}>
          Search
        </Button>
      </div>

      {/* Search results */}
      {searchResults.length > 0 && (
        <div className="border-b bg-zinc-50 p-3 dark:bg-zinc-900">
          <p className="text-xs text-zinc-500 mb-2">{searchResults.length} results</p>
          <div className="space-y-1 max-h-40 overflow-y-auto">
            {searchResults.map((r, i) => (
              <button
                key={i}
                onClick={() => {
                  void fetchPage(r.pageNumber);
                  setSearchResults([]);
                }}
                className="block w-full text-left rounded p-1.5 text-xs hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                <span className="font-medium">Page {r.pageNumber}</span>
                <span className="ml-2 text-zinc-500">{r.snippet}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Page content */}
      <ScrollArea className="flex-1 p-6">
        {loading ? (
          <div className="text-center text-zinc-500 py-8">Loading…</div>
        ) : pageData ? (
          <div>
            {pageData.chapter && (
              <p className="text-xs text-zinc-400 mb-2">{pageData.chapter.title}</p>
            )}
            <div
              className="prose prose-sm dark:prose-invert max-w-none whitespace-pre-wrap select-text cursor-text"
              onMouseUp={() => {
                if (!onTextSelect) return;
                const selection = window.getSelection();
                const text = selection?.toString().trim();
                if (text && text.length > 2) {
                  onTextSelect(text);
                }
              }}
            >
              {pageData.text}
            </div>
          </div>
        ) : (
          <div className="text-center text-zinc-500 py-8">Page not available</div>
        )}
      </ScrollArea>

      {/* Page navigation */}
      <div className="flex items-center justify-between border-t p-3">
        <Button
          variant="outline"
          size="sm"
          onClick={() => void fetchPage(currentPage - 1)}
          disabled={currentPage <= 1 || loading}
        >
          <ChevronLeft className="h-4 w-4" />
        </Button>
        <span className="text-sm text-zinc-500">Page {currentPage}</span>
        <Button
          variant="outline"
          size="sm"
          onClick={() => void fetchPage(currentPage + 1)}
          disabled={loading}
        >
          <ChevronRight className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}
